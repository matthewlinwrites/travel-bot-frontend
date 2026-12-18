import type { DocKind, TripDocument } from "../types/documents";

interface Props {
  documents: Partial<Record<DocKind, TripDocument>>;
  generating: DocKind | null;
  disabled: boolean;
  onGenerate: (kind: DocKind) => void;
}

const ICON: Record<DocKind, string> = { doc: "📄", sheet: "📊" };
const NAME: Record<DocKind, string> = { doc: "Doc", sheet: "Sheet" };

/** Top-right of the chat: write this conversation's plan to a Google Doc or Sheet. */
export function DocumentButtons({ documents, generating, disabled, onGenerate }: Props) {
  return (
    <div className="flex shrink-0 gap-2">
      {(["doc", "sheet"] as const).map((kind) => {
        const exists = !!documents[kind];
        const busy = generating === kind;
        return (
          <button
            key={kind}
            type="button"
            disabled={disabled || generating !== null}
            onClick={() => onGenerate(kind)}
            title={
              exists
                ? `Rewrite the Google ${NAME[kind]} from this conversation`
                : `Create a Google ${NAME[kind]} of this trip plan`
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            {busy ? (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-gray-300 border-t-blue-600" aria-hidden />
            ) : (
              <span aria-hidden>{ICON[kind]}</span>
            )}
            {busy ? "Writing…" : `${exists ? "Update" : "Create"} ${NAME[kind]}`}
          </button>
        );
      })}
    </div>
  );
}
