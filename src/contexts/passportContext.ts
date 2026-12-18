import { createContext, useContext } from "react";
import type { Passport, PassportStatus } from "../types/passport";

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
}

export const PassportContext = createContext<PassportContextValue | null>(null);

export function usePassport(): PassportContextValue {
  const ctx = useContext(PassportContext);
  if (!ctx) throw new Error("usePassport must be used inside PassportProvider");
  return ctx;
}
