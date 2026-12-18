import type { ReactNode } from "react";
import { getGoogleAuthUrl } from "../api/google";
import type { DocsProblem } from "../hooks/useThreadDocuments";
import {
  DOC_LABEL,
  linkView,
  type DocKind,
  type LinkedFile,
  type PanelView,
  type TripDocument,
} from "../types/documents";

interface Props {
  view: PanelView;
  onViewChange: (view: PanelView) => void;
  documents: Partial<Record<DocKind, TripDocument>>;
  links: LinkedFile[];
  generating: DocKind | null;
  problem: DocsProblem | null;
  onDismissProblem: () => void;
  /** Unlink the chat's Doc or Sheet (it stays in Google Drive). */
  onUnlink: (kind: DocKind) => void;
  /** Unlink a linked file (it stays in Google Drive). */
  onUnlinkLinked: (linkId: number) => void;
  map: ReactNode;
}

interface Tab {
  view: PanelView;
  label: string;
  title: string;
  /** What's shown when the tab is open (none for the map). */
  file?: { kind: DocKind; url: string; title: string; reloadKey: string; linked: boolean };
}

const ICON: Record<DocKind, string> = { doc: "📄", sheet: "📊" };

/** The right side of the chat: the map, this chat's Doc / Sheet, or linked files. */
export function RightPanel({
  view,
  onViewChange,
  documents,
  links,
  generating,
  problem,
  onDismissProblem,
  onUnlink,
  onUnlinkLinked,
  map,
}: Props) {
  const tabs: Tab[] = [{ view: "map", label: "🗺️ Map", title: "Map" }];
  for (const kind of ["doc", "sheet"] as const) {
    const d = documents[kind];
    if (!d && generating !== kind) continue;
    tabs.push({
      view: kind,
      label: `${ICON[kind]} ${kind === "doc" ? "Doc" : "Sheet"}`,
      title: d?.title ?? DOC_LABEL[kind],
      file: d && { kind, url: d.url, title: d.title, reloadKey: `${d.file_id}-${d.updated_at}`, linked: false },
    });
  }
  for (const l of links) {
    tabs.push({
      view: linkView(l.id),
      label: `🔗 ${l.title}`,
      title: `${l.title} (linked ${DOC_LABEL[l.kind]})`,
      file: { kind: l.kind, url: l.url, title: l.title, reloadKey: l.file_id, linked: true },
    });
  }
  const current = tabs.find((t) => t.view === view) ?? tabs[0];
  const file = current.file;

  const unlinkCurrent = () => {
    if (!file) return;
    const ok = window.confirm(
      file.linked
        ? `Unlink "${file.title}" from this chat?\n\nIt stays in your Google Drive.`
        : `Unlink "${file.title}" from this chat?\n\nIt stays in your Google Drive. ` +
            `Creating a ${DOC_LABEL[file.kind]} again will make a new file.`
    );
    if (!ok) return;
    if (current.view.startsWith("link:")) onUnlinkLinked(Number(current.view.slice(5)));
    else onUnlink(file.kind);
  };

  return (
    <div className="flex h-screen flex-col">
      {tabs.length > 1 && (
        <div className="flex items-center gap-2 border-b px-3 py-2 dark:border-gray-700">
          <div role="tablist" className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
            {tabs.map((t) => (
              <button
                key={t.view}
                role="tab"
                aria-selected={current.view === t.view}
                onClick={() => onViewChange(t.view)}
                title={t.title}
                className={`max-w-[11rem] shrink-0 truncate rounded-md px-3 py-1 text-sm font-medium ${
                  current.view === t.view
                    ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900"
                    : "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          {file && (
            <div className="flex shrink-0 items-center gap-3">
              <a
                href={file.url}
                target="_blank"
                rel="noreferrer"
                className="text-sm text-blue-600 hover:underline dark:text-blue-400"
                title={file.title}
              >
                Open ↗
              </a>
              <button
                type="button"
                disabled={!file.linked && generating === file.kind}
                onClick={unlinkCurrent}
                title="Unlink from this chat (keeps it in Google Drive)"
                className="rounded-md border border-gray-300 px-2 py-0.5 text-xs text-gray-600 hover:border-red-300 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-red-900/20"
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
        <div className={current.view === "map" ? "h-full" : "hidden"}>{map}</div>
        {current.view !== "map" &&
          (file ? (
            <iframe
              key={file.reloadKey} // reload after a rewrite
              src={`${file.url}?rm=minimal`}
              title={file.title}
              className="h-full w-full border-0 bg-white"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-gray-500">
              <span className="h-6 w-6 animate-spin rounded-full border-2 border-gray-300 border-t-blue-600" aria-hidden />
              Writing your {DOC_LABEL[current.view as DocKind]} from this conversation…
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
