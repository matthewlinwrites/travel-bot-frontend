import { API_BASE } from "./config";
import { authHeaders } from "./auth";
import type { Passport, PassportStatus, PlaceSuggestion, VisitInput } from "../types/passport";

async function ok<T>(res: Response, what: string): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(typeof body.detail === "string" ? body.detail : `Failed to ${what}`);
  }
  return res.json();
}

export async function fetchPassport(): Promise<Passport> {
  return ok(await fetch(`${API_BASE}/passport`, { headers: authHeaders() }), "load passport");
}

export async function savePassportPlace(
  placeId: string,
  status: PassportStatus,
  extra: { visited_on?: string | null; note?: string } = {}
): Promise<Passport> {
  const res = await fetch(`${API_BASE}/passport/places/${encodeURIComponent(placeId)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ status, ...extra }),
  });
  return ok(res, "save place");
}

export async function removePassportPlace(placeId: string): Promise<Passport> {
  const res = await fetch(`${API_BASE}/passport/places/${encodeURIComponent(placeId)}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  return ok(res, "remove place");
}

export async function searchPassportPlaces(q: string): Promise<PlaceSuggestion[]> {
  const res = await fetch(`${API_BASE}/passport/search?q=${encodeURIComponent(q)}`, {
    headers: authHeaders(),
  });
  return ok(res, "search places");
}

/** Log a visit to a place (adds the place as "been" if needed). */
export async function addVisit(placeId: string, visit: VisitInput): Promise<Passport> {
  const res = await fetch(`${API_BASE}/passport/places/${encodeURIComponent(placeId)}/visits`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(visit),
  });
  return ok(res, "save visit");
}

export async function updateVisit(visitId: number, visit: VisitInput): Promise<Passport> {
  const res = await fetch(`${API_BASE}/passport/visits/${visitId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(visit),
  });
  return ok(res, "save visit");
}

/** Delete a country stamp ("been") or "Dreaming of" country ("want"). */
export async function removePassportCountry(
  countryCode: string,
  status: PassportStatus
): Promise<Passport> {
  const res = await fetch(
    `${API_BASE}/passport/countries/${encodeURIComponent(countryCode)}?status=${status}`,
    { method: "DELETE", headers: authHeaders() }
  );
  return ok(res, "remove country");
}

export async function deleteVisit(visitId: number): Promise<Passport> {
  const res = await fetch(`${API_BASE}/passport/visits/${visitId}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  return ok(res, "delete visit");
}
