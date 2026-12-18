import { useRef, useEffect, type ReactNode } from "react";
import { useChat } from "../hooks/useChat";
import { ChatMessage } from "./ChatMessage";
import { ChatInput } from "./ChatInput";
import type { Place } from "../types/chat";
import type { TripDocument } from "../types/documents";

interface Props {
  threadId: number | null;
  hasUnread?: boolean;
  onThreadUpdated: () => void;
  onPlacesChange?: (places: Place[]) => void;
  onClearLocationsRef?: (fn: () => void) => void;
  onDocument?: (doc: TripDocument) => void;
  /** Shown at the top right of the header (the Doc / Sheet buttons). */
  headerActions?: ReactNode;
}

export function Chat({
  threadId,
  hasUnread = false,
  onThreadUpdated,
  onPlacesChange,
  onClearLocationsRef,
  onDocument,
  headerActions,
}: Props) {
  const { messages, isStreaming, isLoading, sendMessage, places, clearLocations } =
    useChat({
      threadId,
      hasUnread,
      onThreadUpdated,
      onDocument,
    });
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    onPlacesChange?.(places);
  }, [places, onPlacesChange]);

  useEffect(() => {
    onClearLocationsRef?.(clearLocations);
  }, [clearLocations, onClearLocationsRef]);

  return (
    <div className="flex h-screen flex-1 flex-col bg-white dark:bg-gray-900">
      <header className="flex items-center justify-between gap-4 border-b px-6 py-4 dark:border-gray-700">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold text-gray-900 dark:text-white">
            Travel Bot
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Plan your trip with AI assistance
          </p>
        </div>
        {headerActions}
      </header>

      <div className="flex-1 overflow-y-auto p-6">
        {isLoading ? (
          <div className="flex h-full items-center justify-center text-gray-400">
            <p>Loading messages...</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-gray-400">
            <p>
              {threadId === null
                ? "Create a new conversation to get started!"
                : "Tell me about your travel plans to get started!"}
            </p>
          </div>
        ) : (
          messages.map((msg, i) => <ChatMessage key={i} message={msg} />)
        )}
        <div ref={messagesEndRef} />
      </div>

      <ChatInput
        onSend={sendMessage}
        disabled={isStreaming || threadId === null}
      />
    </div>
  );
}
