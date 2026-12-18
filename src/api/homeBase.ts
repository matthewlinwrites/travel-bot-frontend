import { API_BASE } from "./config";
import { authHeaders } from "./auth";
import type { HomeBase } from "../types/homeBase";

async function ok(res: Response, what: string): Promise<HomeBase | null> {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(typeof body.detail === "string" ? body.detail : `Failed to ${what}`);
  }
  return (await res.json()).home_base;
}

export async function fetchHomeBase(): Promise<HomeBase | null> {
  return ok(await fetch(`${API_BASE}/home-base`, { headers: authHeaders() }), "load home base");
}

export async function setHomeBase(placeId: string): Promise<HomeBase | null> {
  const res = await fetch(`${API_BASE}/home-base`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ place_id: placeId }),
  });
  return ok(res, "save home base");
}

export async function clearHomeBase(): Promise<HomeBase | null> {
  return ok(await fetch(`${API_BASE}/home-base`, { method: "DELETE", headers: authHeaders() }), "remove home base");
}
