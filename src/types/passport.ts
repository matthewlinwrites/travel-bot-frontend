export type PassportStatus = "been" | "want";
export type PlaceKind = "country" | "region" | "city" | "place";

/** An itinerary kept in Google Docs or Google Sheets. */
export interface VisitLink {
  id: number;
  kind: "doc" | "sheet";
  url: string;
  title: string;
}

/** One trip to a place. A place can have any number of visits. */
export interface Visit {
  id: number;
  start_date: string; // YYYY-MM-DD
  end_date: string;
  note: string;
  links: VisitLink[];
}

/** What the visit form sends: links are replaced as a set. */
export interface VisitInput {
  start_date: string;
  end_date: string;
  note: string;
  links: { url: string; title?: string }[];
}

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
  visits: Visit[];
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
  visits_count: number;
  days_traveled: number;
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
