/** The user's home address (from Google), set in Settings. */
export interface HomeBase {
  place_id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  country_code: string;
  country_name: string;
  region: string;
  city: string;
  updated_at: string;
}
