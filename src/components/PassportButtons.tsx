import { usePassport } from "../contexts/passportContext";
import type { PassportStatus } from "../types/passport";

const OPTIONS: { status: PassportStatus; label: string; icon: string; on: string }[] = [
  {
    status: "been",
    label: "Been here",
    icon: "✓",
    on: "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700",
  },
  {
    status: "want",
    label: "Want to go",
    icon: "★",
    on: "border-amber-500 bg-amber-500 text-white hover:bg-amber-600",
  },
];

/** Two toggles that put a place in the passport. Clicking the active one removes it. */
export function PassportButtons({ placeId, size = "md" }: { placeId: string; size?: "sm" | "md" }) {
  const { statusOf, setStatus, pending } = usePassport();
  const current = statusOf(placeId);
  const busy = pending.has(placeId);
  const pad = size === "sm" ? "px-2 py-0.5 text-xs" : "px-3 py-1.5 text-sm";

  return (
    <div className="flex gap-2" role="group" aria-label="Add to passport">
      {OPTIONS.map((o) => {
        const active = current === o.status;
        return (
          <button
            key={o.status}
            type="button"
            disabled={busy}
            aria-pressed={active}
            onClick={(e) => {
              e.stopPropagation();
              setStatus(placeId, active ? null : o.status);
            }}
            className={`inline-flex items-center gap-1 rounded-full border font-medium transition-colors disabled:opacity-60 ${pad} ${
              active
                ? o.on
                : "border-gray-300 text-gray-700 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-800"
            }`}
            title={active ? `Remove from "${o.label}"` : `Add to "${o.label}"`}
          >
            <span aria-hidden>{o.icon}</span>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
