import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  addVisit,
  deleteVisit,
  fetchPassport,
  removePassportCountry,
  removePassportPlace,
  savePassportPlace,
  updateVisit,
} from "../api/passport";
import type { Passport, PassportStatus, VisitInput } from "../types/passport";
import { PassportContext } from "./passportContext";

/** Loads the passport once per login and keeps every screen in sync. */
export function PassportProvider({ userId, children }: { userId: number | null; children: ReactNode }) {
  const [passport, setPassport] = useState<Passport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (userId === null) return;
    let cancelled = false;
    fetchPassport()
      .then((p) => !cancelled && setPassport(p))
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
      setPassport(null);
    };
  }, [userId]);

  const statusOf = useCallback(
    (placeId: string) => passport?.places.find((p) => p.place_id === placeId)?.status ?? null,
    [passport]
  );

  const setStatus = useCallback(
    async (
      placeId: string,
      status: PassportStatus | null,
      extra?: { visited_on?: string | null; note?: string }
    ) => {
      setPending((s) => new Set(s).add(placeId));
      setError(null);
      try {
        // The server answers with the whole passport, so stats stay correct.
        setPassport(
          status === null
            ? await removePassportPlace(placeId)
            : await savePassportPlace(placeId, status, extra)
        );
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setPending((s) => {
          const next = new Set(s);
          next.delete(placeId);
          return next;
        });
      }
    },
    []
  );

  // Errors are thrown to the form that asked, so it can show them in place.
  const saveVisit = useCallback(
    async (placeId: string, visitId: number | null, visit: VisitInput) => {
      setPassport(visitId === null ? await addVisit(placeId, visit) : await updateVisit(visitId, visit));
    },
    []
  );
  const removeVisit = useCallback(async (visitId: number) => {
    setPassport(await deleteVisit(visitId));
  }, []);

  const removeCountry = useCallback(async (countryCode: string, status: PassportStatus) => {
    setError(null);
    try {
      setPassport(await removePassportCountry(countryCode, status));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  const value = useMemo(
    () => ({ passport, error, statusOf, setStatus, pending, saveVisit, removeVisit, removeCountry }),
    [passport, error, statusOf, setStatus, pending, saveVisit, removeVisit, removeCountry]
  );
  return <PassportContext.Provider value={value}>{children}</PassportContext.Provider>;
}
