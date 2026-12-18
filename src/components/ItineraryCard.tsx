import type { ItineraryItem } from "../utils/itinerary";

function PinIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      className="mt-0.5 h-3.5 w-3.5 shrink-0"
    >
      <path
        fillRule="evenodd"
        d="M9.69 18.933l.003.001C9.89 19.02 10 19 10 19s.11.02.308-.066l.002-.001.006-.003.018-.008a5.741 5.741 0 00.281-.14c.186-.096.446-.24.757-.433.62-.384 1.445-.966 2.274-1.765C15.302 14.988 17 12.493 17 9A7 7 0 103 9c0 3.492 1.698 5.988 3.355 7.584a13.731 13.731 0 002.273 1.765 11.842 11.842 0 00.976.544l.062.029.018.008.006.003zM10 11.25a2.25 2.25 0 100-4.5 2.25 2.25 0 000 4.5z"
        clipRule="evenodd"
      />
    </svg>
  );
}

/** One itinerary entry rendered as a card inside an assistant message. */
export function ItineraryCard({ item }: { item: ItineraryItem }) {
  const { time, title, location, details } = item;
  return (
    <li className="flex gap-3 rounded-lg border border-gray-200 bg-white p-3 shadow-sm dark:border-gray-700 dark:bg-gray-900">
      <div className="w-20 shrink-0 border-r border-gray-200 pr-3 text-xs leading-snug font-semibold text-blue-600 tabular-nums dark:border-gray-700 dark:text-blue-400">
        {time ?? <span className="text-gray-400 dark:text-gray-500">—</span>}
      </div>
      <div className="min-w-0 flex-1">
        <div className="leading-snug font-medium text-gray-900 dark:text-gray-100">
          {title}
        </div>
        {location && (
          <div className="mt-1 flex items-start gap-1 text-xs text-gray-500 dark:text-gray-400">
            <PinIcon />
            <span className="min-w-0">{location}</span>
          </div>
        )}
        {details.length > 0 && (
          <dl className="mt-1.5 space-y-0.5 text-xs text-gray-500 dark:text-gray-400">
            {details.map((d, i) => (
              <div key={i} className="flex gap-1">
                {d.label && (
                  <dt className="shrink-0 font-medium text-gray-600 dark:text-gray-300">
                    {d.label}:
                  </dt>
                )}
                <dd className="min-w-0">{d.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </li>
  );
}
