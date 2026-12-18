import type { ReactNode } from "react";
import { getGoogleAuthUrl } from "../api/google";
import type { DocsProblem } from "../hooks/useThreadDocuments";
import { DOC_LABEL, type DocKind, type TripDocument } from "../types/documents";

export type PanelView = "map" | DocKind;

interface Props {
  view: PanelView;
  onViewChange: (view: PanelView) => void;
  documents: Partial<Record<DocKind, TripDocument>>;
  generating: DocKind | null;
  problem: DocsProblem | null;
  onDismissProblem: () => void;
  /** Unlink the Doc or Sheet from this chat (it stays in Google Drive). */
  onUnlink: (kind: DocKind) => void;
  map: ReactNode;
}

const TABS: { view: PanelView; label: string }[] = [
  { view: "map", label: "🗺️ Map" },
  { view: "doc", label: "📄 Doc" },
  { view: "sheet", label: "📊 Sheet" },
];

/** The right side of the chat: the map, or this thread's Google Doc / Sheet. */
export function RightPanel({
  view,
  onViewChange,
  documents,
  generating,
  problem,
  onDismissProblem,
  onUnlink,
  map,
}: Props) {
  // A tab per thing that exists (or is being written); Map is always there.
  const tabs = TABS.filter((t) => t.view === "map" || documents[t.view] || generating === t.view);
  const doc = view === "map" ? undefined : documents[view];

  return (
    <div className="flex h-screen flex-col">
      {tabs.length > 1 && (
        <div role="tablist" className="flex items-center gap-1 border-b px-3 py-2 dark:border-gray-700">
          {tabs.map((t) => (
            <button
              key={t.view}
              role="tab"
              aria-selected={view === t.view}
              onClick={() => onViewChange(t.view)}
              className={`rounded-md px-3 py-1 text-sm font-medium ${
                view === t.view
                  ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900"
                  : "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
              }`}
            >
              {t.label}
            </button>
          ))}
          {doc && (
            <div className="ml-auto flex min-w-0 items-center gap-3">
              <a
                href={doc.url}
                target="_blank"
                rel="noreferrer"
                className="truncate text-sm text-blue-600 hover:underline dark:text-blue-400"
                title={doc.title}
              >
                Open in {DOC_LABEL[doc.kind]} ↗
              </a>
              <button
                type="button"
                disabled={generating === doc.kind}
                onClick={() => {
                  const ok = window.confirm(
                    `Unlink "${doc.title}" from this chat?\n\nIt stays in your Google Drive. ` +
                      `Creating a ${DOC_LABEL[doc.kind]} again will make a new file.`
                  );
                  if (ok) onUnlink(doc.kind);
                }}
                title={`Unlink this ${DOC_LABEL[doc.kind]} from the chat (keeps it in Drive)`}
                className="shrink-0 rounded-md border border-gray-300 px-2 py-0.5 text-xs text-gray-600 hover:border-red-300 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-red-900/20"
              >
                Unlink
              </button>
            </div>
          )}
        </div>
      )}

      {problem && <ProblemBanner problem={problem} onDismiss={onDismissProblem} />}

      <div className="relative min-h-0 flex-1">
        {/* Keep the map mounted so it doesn't reload when switching tabs. */}
        <div className={view === "map" ? "h-full" : "hidden"}>{map}</div>
        {view !== "map" &&
          (doc ? (
            <iframe
              key={`${doc.file_id}-${doc.updated_at}`} // reload after a rewrite
              src={`${doc.url}?rm=minimal`}
              title={doc.title}
              className="h-full w-full border-0 bg-white"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-gray-500">
              <span className="h-6 w-6 animate-spin rounded-full border-2 border-gray-300 border-t-blue-600" aria-hidden />
              Writing your {DOC_LABEL[view]} from this conversation…
            </div>
          ))}
      </div>
    </div>
  );
}

function ProblemBanner({ problem, onDismiss }: { problem: DocsProblem; onDismiss: () => void }) {
  const connect = problem.code === "google_not_connected" || problem.code === "google_reconnect";
  return (
    <div className="flex items-start gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
      <span className="flex-1">{problem.message}</span>
      {connect && (
        <button
          type="button"
          onClick={async () => {
            try {
              window.location.href = await getGoogleAuthUrl();
            } catch (e) {
              console.error("Failed to get auth URL:", e);
            }
          }}
          className="shrink-0 rounded-md bg-amber-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-700"
        >
          {problem.code === "google_reconnect" ? "Reconnect Google" : "Connect Google"}
        </button>
      )}
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="shrink-0 text-amber-700 hover:text-amber-900">
        ✕
      </button>
    </div>
  );
}
