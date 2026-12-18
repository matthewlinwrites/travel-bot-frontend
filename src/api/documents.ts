import { API_BASE } from "./config";
import { authHeaders } from "./auth";
import type { DocKind, DocsReady, LinkedFile, TripDocument } from "../types/documents";

/** An error the user can act on; code says what (e.g. "google_reconnect"). */
export class DocsError extends Error {
  code: string | null;
  constructor(message: string, code: string | null = null) {
    super(message);
    this.code = code;
  }
}

export async function fetchDocuments(
  threadId: number
): Promise<{ documents: TripDocument[]; links: LinkedFile[]; ready: DocsReady }> {
  const res = await fetch(`${API_BASE}/threads/${threadId}/documents`, { headers: authHeaders() });
  if (!res.ok) throw new DocsError("Failed to load documents");
  return res.json();
}

export async function generateDocument(threadId: number, kind: DocKind): Promise<TripDocument> {
  const res = await fetch(`${API_BASE}/threads/${threadId}/documents`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ kind, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = body.detail;
    if (detail && typeof detail === "object") throw new DocsError(detail.message, detail.code);
    throw new DocsError(typeof detail === "string" ? detail : "Couldn't create the file. Try again.");
  }
  return body.document;
}

/** Unlink the chat's Doc or Sheet. The file stays in the user's Google Drive. */
export async function unlinkDocument(threadId: number, kind: DocKind): Promise<void> {
  const res = await fetch(`${API_BASE}/threads/${threadId}/documents/${kind}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok) throw new DocsError("Couldn't unlink the file. Try again.");
}

/** Link an existing Google Doc/Sheet by its URL. Returns the chat's links. */
export async function linkFile(
  threadId: number,
  url: string,
  title: string,
  replace = false
): Promise<{ link: LinkedFile; links: LinkedFile[]; documents: TripDocument[] }> {
  const res = await fetch(`${API_BASE}/threads/${threadId}/links`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ url, title, replace }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = body.detail;
    // replace_needed: the chat already has a Doc/Sheet of this kind.
    if (detail && typeof detail === "object") throw new DocsError(detail.message, detail.code);
    throw new DocsError(typeof detail === "string" ? detail : "Couldn't link that file.");
  }
  return body;
}

export async function unlinkFile(threadId: number, linkId: number): Promise<LinkedFile[]> {
  const res = await fetch(`${API_BASE}/threads/${threadId}/links/${linkId}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok) throw new DocsError("Couldn't unlink the file. Try again.");
  return (await res.json()).links;
}
