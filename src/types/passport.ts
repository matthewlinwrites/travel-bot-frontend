export type PassportStatus = "been" | "want";
export type PlaceKind = "country" | "region" | "city" | "place";

/** A place in the user's passport (any Google place: country, city or venue). */
export interface SavedPlace {
  id: number;
  place_id: string;
  status: PassportStatus;
  kind: PlaceKind;
  name: string;
  address: string;
  lat: number;
  lng: number;
  type_label: string;
  country_code: string;
  country_name: string;
  region: string;
  city: string;
  visited_on: string | null;
  note: string;
  created_at: string;
  updated_at: string;
}

export interface CountryStamp {
  code: string;
  name: string;
  been: number;
  want: number;
  first_visited: string | null;
}

export interface PassportSummary {
  countries_been: number;
  cities_been: number;
  places_been: number;
  want_count: number;
  countries_want: number;
  stamps: CountryStamp[];
  wishlist_countries: CountryStamp[];
}

export interface Passport {
  summary: PassportSummary;
  places: SavedPlace[];
}

export interface PlaceSuggestion {
  place_id: string;
  name: string;
  secondary: string;
  kind: PlaceKind;
}
