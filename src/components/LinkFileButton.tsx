import { useEffect, useRef, useState, type FormEvent } from "react";

interface Props {
  disabled: boolean;
  /** Link the file: true if linked, false if the user cancelled (e.g. declined to
   * replace the current Doc). Reject with an Error to show its message. */
  onLink: (url: string, title: string) => Promise<boolean>;
}

/** Header button + popover: link an existing Google Doc or Sheet by URL. */
export function LinkFileButton({ disabled, onLink }: Props) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  // Close on a click outside or Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (await onLink(url.trim(), title.trim())) {
        setUrl("");
        setTitle("");
        setOpen(false);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="Link an existing Google Doc or Sheet to this chat"
        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
      >
        <span aria-hidden>🔗</span> Link
      </button>
      {open && (
        <form
          onSubmit={submit}
          className="absolute right-0 top-full z-20 mt-2 w-80 space-y-2 rounded-lg border border-gray-200 bg-white p-3 shadow-lg dark:border-gray-700 dark:bg-gray-800"
        >
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Link an existing Google Doc or Sheet. It opens next to the chat, where you can edit
            it. A chat has one Doc and one Sheet.
          </p>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://docs.google.com/…"
            aria-label="Google Doc or Sheet link"
            autoFocus
            required
            className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-900 dark:text-white"
          />
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Name (optional), e.g. Budget"
            aria-label="Name"
            maxLength={120}
            className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-900 dark:text-white"
          />
          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md px-2.5 py-1 text-sm text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !url.trim()}
              className="rounded-md bg-blue-600 px-3 py-1 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {busy ? "Linking…" : "Link"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
