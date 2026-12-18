import { useCallback, useEffect, useState } from "react";
import { DocsError, fetchDocuments, generateDocument, unlinkDocument } from "../api/documents";
import type { DocKind, DocsReady, TripDocument } from "../types/documents";

export interface DocsProblem {
  message: string;
  code: string | null;
}

/** The active thread's Google Doc and Sheet, and generating them. */
export function useThreadDocuments(threadId: number | null) {
  const [documents, setDocuments] = useState<Partial<Record<DocKind, TripDocument>>>({});
  const [ready, setReady] = useState<DocsReady | null>(null);
  const [generating, setGenerating] = useState<DocKind | null>(null);
  const [problem, setProblem] = useState<DocsProblem | null>(null);

  useEffect(() => {
    setDocuments({});
    setProblem(null);
    if (threadId === null) return;
    let cancelled = false;
    fetchDocuments(threadId)
      .then(({ documents, ready }) => {
        if (cancelled) return;
        setDocuments(Object.fromEntries(documents.map((d) => [d.kind, d])));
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

  return { documents, ready, generating, problem, generate, unlink, upsert, clearProblem: () => setProblem(null) };
}
