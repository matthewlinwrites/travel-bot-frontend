export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface Location {
  name: string;
  lat: number;
  lng: number;
}

export type PlaceCategory =
  | "food"
  | "cafe"
  | "nightlife"
  | "wellness"
  | "sightseeing"
  | "activity"
  | "shopping"
  | "lodging"
  | "other";

/** A real place the assistant recommended (from Google Places). */
export interface Place {
  place_id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating: number | null;
  user_rating_count: number | null;
  price_level: string;
  maps_url: string;
  type_label: string;
  category: PlaceCategory;
  query: string;
}

/** Full details for the card shown when a place pin is clicked. */
export interface PlaceDetails {
  place_id: string;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  rating: number | null;
  user_rating_count: number | null;
  price_level: string;
  price_range: string;
  type_label: string;
  summary: string;
  open_now: boolean | null;
  hours: string[];
  phone: string;
  website: string;
  maps_url: string;
  features: string[];
  photos: { url: string; attribution: string }[];
  reviews: { author: string; rating: number | null; when: string; text: string }[];
}

export interface Thread {
  id: number;
  title: string;
  created_at: string;
  updated_at: string;
  /** The app posted a reminder here that the user hasn't seen yet. */
  has_unread?: boolean;
}

export interface User {
  id: number;
  email: string;
  display_name: string;
  preferred_language: string;
  travel_style: string;
  ical_url: string;
  google_calendar_connected: boolean;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface SettingsUpdate {
  display_name?: string;
  preferred_language?: string;
  travel_style?: string;
  ical_url?: string;
}
