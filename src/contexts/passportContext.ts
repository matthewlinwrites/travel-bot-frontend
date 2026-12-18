import { createContext, useContext } from "react";
import type { Passport, PassportStatus, VisitInput } from "../types/passport";

export interface PassportContextValue {
  passport: Passport | null;
  error: string | null;
  /** The place's status in the passport, or null if it isn't saved. */
  statusOf: (placeId: string) => PassportStatus | null;
  /** Save with a status, move between lists, or remove (status null). */
  setStatus: (
    placeId: string,
    status: PassportStatus | null,
    extra?: { visited_on?: string | null; note?: string }
  ) => Promise<void>;
  pending: Set<string>;
  /** Log a new visit (visitId null) or edit one. Throws so forms can show why. */
  saveVisit: (placeId: string, visitId: number | null, visit: VisitInput) => Promise<void>;
  removeVisit: (visitId: number) => Promise<void>;
  /** Remove every place in a country from one list (a stamp, or a wishlist country). */
  removeCountry: (countryCode: string, status: PassportStatus) => Promise<void>;
}

export const PassportContext = createContext<PassportContextValue | null>(null);

export function usePassport(): PassportContextValue {
  const ctx = useContext(PassportContext);
  if (!ctx) throw new Error("usePassport must be used inside PassportProvider");
  return ctx;
}
