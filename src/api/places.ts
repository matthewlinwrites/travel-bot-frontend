import { API_BASE } from "./config";
import { authHeaders } from "./auth";
import type { PlaceDetails } from "../types/chat";

export async function fetchPlaceDetails(placeId: string): Promise<PlaceDetails> {
  const res = await fetch(`${API_BASE}/places/${encodeURIComponent(placeId)}`, {
    headers: authHeaders(),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || "Failed to load place details");
  }
  return res.json();
}
