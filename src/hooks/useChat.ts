import { useState, useCallback, useEffect, useRef } from "react";
import type { ChatMessage, Place } from "../types/chat";
import type { TripDocument } from "../types/documents";
import { authHeaders } from "../api/auth";
import {
  clearPlaces as clearPlacesApi,
  fetchMessages,
  fetchPlaces,
  generateThreadTitle,
  markThreadRead,
} from "../api/threads";
import { API_BASE } from "../api/config";

const API_URL = `${API_BASE}/chat`;

interface UseChatOptions {
  threadId: number | null;
  /** The thread has a reminder the user hasn't seen (from the sidebar poll). */
  hasUnread?: boolean;
  onThreadUpdated?: () => void;
  /** The assistant created or rewrote a Google Doc/Sheet during the reply. */
  onDocument?: (doc: TripDocument) => void;
}

export function useChat({ threadId, hasUnread = false, onThreadUpdated, onDocument }: UseChatOptions) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [places, setPlaces] = useState<Place[]>([]);
  const onThreadUpdatedRef = useRef(onThreadUpdated);
  useEffect(() => {
    onThreadUpdatedRef.current = onThreadUpdated;
  }, [onThreadUpdated]);
  const onDocumentRef = useRef(onDocument);
  useEffect(() => {
    onDocumentRef.current = onDocument;
  }, [onDocument]);

  // A reminder arrived in this thread: show it, then clear the unread dot.
  // Waits while a reply is streaming so it doesn't overwrite it.
  useEffect(() => {
    if (!hasUnread || threadId === null || isStreaming) return;
    let cancelled = false;
    fetchMessages(threadId)
      .then((msgs) => {
        if (cancelled) return;
        setMessages(msgs);
        return markThreadRead(threadId).then(() => onThreadUpdatedRef.current?.());
      })
      .catch((err) => console.error("Failed to load reminder:", err));
    return () => {
      cancelled = true;
    };
  }, [hasUnread, threadId, isStreaming]);

  // Load persisted messages when threadId changes
  useEffect(() => {
    if (threadId === null) {
      setMessages([]);
      setPlaces([]);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    setPlaces([]);
    const savedPlaces = fetchPlaces(threadId).catch((err) => {
      console.error("Failed to load places:", err);
      return [] as Place[];
    });
    fetchMessages(threadId)
      .then(async (msgs) => {
        if (cancelled) return;
        setMessages(msgs);

        // The map shows the latest reply's place search results, if any
        const saved = await savedPlaces;
        if (!cancelled) setPlaces(saved);
      })
      .catch((err) => console.error("Failed to load messages:", err))
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [threadId]);

  const addPlaces = useCallback((newPlaces: Place[]) => {
    setPlaces((prev) => {
      const seen = new Set(prev.map((p) => p.place_id));
      const unique = newPlaces.filter((p) => !seen.has(p.place_id));
      return unique.length > 0 ? [...prev, ...unique] : prev;
    });
  }, []);

  const sendMessage = useCallback(
    async (content: string) => {
      const userMessage: ChatMessage = { role: "user", content };
      const updatedMessages = [...messages, userMessage];
      setMessages(updatedMessages);
      setIsStreaming(true);

      // Auto-title: if this is the first user message, set thread title
      const isFirstMessage = messages.length === 0;

      // The map shows only this reply's pins
      setPlaces([]);

      try {
        const response = await fetch(API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...authHeaders() },
          body: JSON.stringify({
            messages: updatedMessages,
            thread_id: threadId,
            // So the assistant knows the user's "today" and which timezone to use
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const reader = response.body?.getReader();
        if (!reader) throw new Error("No response body");

        const decoder = new TextDecoder();
        let assistantContent = "";

        setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const text = decoder.decode(value, { stream: true });
          const lines = text.split("\n");

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const data = line.slice(6);
              if (data === "[DONE]") continue;

              try {
                const parsed = JSON.parse(data);
                if (parsed.places) {
                  const { category, query, results } = parsed.places;
                  addPlaces(
                    (results as Omit<Place, "category" | "query">[]).map((r) => ({
                      ...r,
                      category,
                      query,
                    }))
                  );
                } else if (parsed.document) {
                  onDocumentRef.current?.(parsed.document as TripDocument);
                } else if (parsed.tool_call) {
                  // Show a status message while the tool executes
                  const toolName = parsed.tool_call.name;
                  const toolArgs = parsed.tool_call.arguments;
                  let statusText: string;
                  if (toolName === "create_calendar_event") {
                    statusText = `Creating calendar event: ${toolArgs.summary || "event"}...\n\n`;
                  } else if (toolName === "update_calendar_event") {
                    statusText = `Updating calendar event: ${toolArgs.event_summary || "event"}...\n\n`;
                  } else if (toolName === "search_places") {
                    statusText = `Searching Google Maps: ${toolArgs.query || "places"}...\n\n`;
                  } else if (toolName === "create_trip_document") {
                    statusText = `Writing your Google ${toolArgs.kind === "sheet" ? "Sheet" : "Doc"}...\n\n`;
                  } else if (toolName === "delete_calendar_event") {
                    statusText = `Deleting calendar event: ${toolArgs.event_summary || "event"}...\n\n`;
                  } else {
                    statusText = `Running ${toolName}...\n\n`;
                  }
                  assistantContent += statusText;
                  setMessages((prev) => {
                    const updated = [...prev];
                    updated[updated.length - 1] = {
                      role: "assistant",
                      content: assistantContent,
                    };
                    return updated;
                  });
                } else {
                  assistantContent += parsed.content;
                  setMessages((prev) => {
                    const updated = [...prev];
                    updated[updated.length - 1] = {
                      role: "assistant",
                      content: assistantContent,
                    };
                    return updated;
                  });
                }
              } catch {
                // skip malformed chunks
              }
            }
          }
        }

        // Auto-title after first message using LLM
        if (isFirstMessage && threadId !== null) {
          generateThreadTitle(threadId, content)
            .then(() => onThreadUpdated?.())
            .catch(() => onThreadUpdated?.());
        } else {
          onThreadUpdated?.();
        }
      } catch (error) {
        console.error("Chat error:", error);
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: "Sorry, something went wrong. Please try again.",
          },
        ]);
      } finally {
        setIsStreaming(false);
      }
    },
    [messages, threadId, onThreadUpdated, addPlaces]
  );

  const clearLocations = useCallback(() => {
    setPlaces([]);
    if (threadId !== null) {
      clearPlacesApi(threadId).catch((err) =>
        console.error("Failed to clear places:", err)
      );
    }
  }, [threadId]);

  return {
    messages,
    isStreaming,
    isLoading,
    sendMessage,
    places,
    clearLocations,
  };
}
