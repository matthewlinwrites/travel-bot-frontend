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

/** An existing Google Doc or Sheet the user linked to the chat. Shown in the
 * side panel for the user to edit; the app never writes to it. */
export interface LinkedFile {
  id: number;
  kind: DocKind;
  file_id: string;
  url: string;
  title: string;
}

/** The side panel's tab: "map", the chat's own Doc/Sheet, or a linked file. */
export type PanelView = "map" | DocKind | `link:${number}`;

export const linkView = (id: number): PanelView => `link:${id}`;

export const DOC_LABEL: Record<DocKind, string> = { doc: "Google Doc", sheet: "Google Sheet" };
