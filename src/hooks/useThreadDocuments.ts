import { useCallback, useEffect, useState } from "react";
import { DocsError, fetchDocuments, generateDocument, linkFile, unlinkDocument, unlinkFile } from "../api/documents";
import type { DocKind, DocsReady, LinkedFile, TripDocument } from "../types/documents";

export interface DocsProblem {
  message: string;
  code: string | null;
}

/** The active thread's Google Doc and Sheet, and generating them. */
export function useThreadDocuments(threadId: number | null) {
  const [documents, setDocuments] = useState<Partial<Record<DocKind, TripDocument>>>({});
  const [links, setLinks] = useState<LinkedFile[]>([]);
  const [ready, setReady] = useState<DocsReady | null>(null);
  const [generating, setGenerating] = useState<DocKind | null>(null);
  const [problem, setProblem] = useState<DocsProblem | null>(null);

  useEffect(() => {
    setDocuments({});
    setLinks([]);
    setProblem(null);
    if (threadId === null) return;
    let cancelled = false;
    fetchDocuments(threadId)
      .then(({ documents, links, ready }) => {
        if (cancelled) return;
        setDocuments(Object.fromEntries(documents.map((d) => [d.kind, d])));
        setLinks(links ?? []);
        setReady(ready);
      })
      .catch((e) => console.error("Failed to load documents:", e));
    return () => {
      cancelled = true;
    };
  }, [threadId]);

  /** Add or replace a document (from generate, or from the chat stream). */
  const upsert = useCallback((doc: TripDocument) => {
    setDocuments((prev) => ({ ...prev, [doc.kind]: doc }));
  }, []);

  const generate = useCallback(
    async (kind: DocKind): Promise<TripDocument | null> => {
      if (threadId === null) return null;
      setGenerating(kind);
      setProblem(null);
      try {
        const doc = await generateDocument(threadId, kind);
        upsert(doc);
        return doc;
      } catch (e) {
        const err = e as DocsError;
        setProblem({ message: err.message, code: err.code ?? null });
        return null;
      } finally {
        setGenerating(null);
      }
    },
    [threadId, upsert]
  );

  /** Forget the chat's Doc or Sheet (it stays in Drive); true on success. */
  const unlink = useCallback(
    async (kind: DocKind): Promise<boolean> => {
      if (threadId === null) return false;
      setProblem(null);
      try {
        await unlinkDocument(threadId, kind);
        setDocuments((prev) => {
          const next = { ...prev };
          delete next[kind];
          return next;
        });
        return true;
      } catch (e) {
        setProblem({ message: (e as Error).message, code: null });
        return false;
      }
    },
    [threadId]
  );

  /** Link an existing file; throws with a message to show in the form. */
  const link = useCallback(
    async (url: string, title: string, replace = false): Promise<LinkedFile> => {
      if (threadId === null) throw new DocsError("Start a conversation first.");
      const { link, links, documents } = await linkFile(threadId, url, title, replace);
      setLinks(links);
      // Linking replaces a generated file of the same kind (it stays in Drive).
      setDocuments(Object.fromEntries(documents.map((d) => [d.kind, d])));
      return link;
    },
    [threadId]
  );

  const unlinkLinked = useCallback(
    async (linkId: number): Promise<boolean> => {
      if (threadId === null) return false;
      setProblem(null);
      try {
        setLinks(await unlinkFile(threadId, linkId));
        return true;
      } catch (e) {
        setProblem({ message: (e as Error).message, code: null });
        return false;
      }
    },
    [threadId]
  );

  return {
    documents,
    links,
    ready,
    generating,
    problem,
    generate,
    unlink,
    link,
    unlinkLinked,
    upsert,
    clearProblem: () => setProblem(null),
  };
}
