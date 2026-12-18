export type DocKind = "doc" | "sheet";

/** A Google Doc or Sheet generated from a conversation (one of each per thread). */
export interface TripDocument {
  kind: DocKind;
  file_id: string;
  url: string;
  title: string;
  updated_at: string;
}

/** Whether Google is connected with permission to create Docs and Sheets. */
export interface DocsReady {
  ok: boolean;
  code: "google_not_connected" | "google_reconnect" | null;
  message: string | null;
}

export const DOC_LABEL: Record<DocKind, string> = { doc: "Google Doc", sheet: "Google Sheet" };
