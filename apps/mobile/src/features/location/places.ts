import type { PlaceSuggestion } from '@buybuild/contracts/types';

export interface PlaceRow {
  key: string;
  pincode: string;
  name: string;
  detail: string;
  /** A city or district: it has many pincodes, and the one sent with it is a stand-in. */
  isWholeCity: boolean;
}

/**
 * `/v1/geo/suggest` as rows to pick from. Only the label says what a match is:
 * "Area, District, State" for an area, "City, State" for a whole city, and
 * "580021, dash, City, State" for a typed pincode.
 */
export function placeRows(suggestions: readonly PlaceSuggestion[]): PlaceRow[] {
  return suggestions.map(({ label, pincode, city, district, state }) => {
    const key = `${pincode}-${label}`;
    if (label.startsWith(pincode)) {
      return { key, pincode, name: city ?? district, detail: state, isWholeCity: false };
    }
    const parts = label.split(', ');
    const isWholeCity = parts.length < 3;
    const cut = isWholeCity ? 1 : parts.length - 2;
    return {
      key,
      pincode,
      name: parts.slice(0, cut).join(', '),
      detail: parts.slice(cut).join(', '),
      isWholeCity,
    };
  });
}
