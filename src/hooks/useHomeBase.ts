import { useCallback, useEffect, useState } from "react";
import { clearHomeBase, fetchHomeBase, setHomeBase } from "../api/homeBase";
import type { HomeBase } from "../types/homeBase";

/** Load the home base, and set or clear it (changes save immediately). */
export function useHomeBase() {
  const [home, setHome] = useState<HomeBase | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchHomeBase()
      .then((h) => !cancelled && setHome(h))
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const run = useCallback(async (action: () => Promise<HomeBase | null>) => {
    setError(null);
    try {
      setHome(await action());
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }, []);

  const change = useCallback((placeId: string) => run(() => setHomeBase(placeId)), [run]);
  const clear = useCallback(() => run(clearHomeBase), [run]);

  return { home, loading, error, change, clear };
}
