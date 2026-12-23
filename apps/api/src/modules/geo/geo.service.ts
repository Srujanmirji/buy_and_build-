import type { DistrictAreas, PincodePlace, Place, PlaceSuggestion } from '@buybuild/contracts/types';

import { BadRequestError, NotFoundError } from '../../platform/http/app-error.js';
import { citiesStartingWith, everydayCity } from './city-names.js';
import type { GeoRepository } from './geo.repository.js';

type Repository = Pick<
  GeoRepository,
  'findByPincode' | 'findNearest' | 'findPlaces' | 'listAreas' | 'searchAreas' | 'searchDistricts'
>;

/** A dropdown longer than this is not a dropdown. */
const MAX_SUGGESTIONS = 8;

type PlaceRow = NonNullable<Awaited<ReturnType<GeoRepository['findByPincode']>>>;

/**
 * India Post ships everything upper case — "DHARWAD", "KARNATAKA".
 *
 * Cased here rather than in each caller so every screen agrees, and rather
 * than in the loader so the stored data stays faithful to its source.
 */
function toTitleCase(value: string): string {
  return value
    .toLowerCase()
    .replace(/(^|[\s(/-])([a-z])/g, (_match, boundary: string, letter: string) =>
      `${boundary}${letter.toUpperCase()}`,
    );
}

function toPlace(row: PlaceRow, picked?: string): Place {
  const city = everydayCity(row, picked);
  return {
    pincode: row.pincode,
    district: toTitleCase(row.district),
    ...(city === undefined ? {} : { city }),
    state: toTitleCase(row.state),
    latitude: row.latitude,
    longitude: row.longitude,
    isDeliverable: row.isDeliverable,
  };
}

export class GeoService {
  constructor(private readonly repository: Repository) {}

  /** `picked` is the city the person said the pincode is in, if they did. */
  async lookupPincode(pincode: string, picked?: string): Promise<PincodePlace> {
    const row = await this.repository.findByPincode(pincode);
    if (!row) throw new NotFoundError('PINCODE_NOT_FOUND', 'We do not recognise that pincode');
    return { ...toPlace(row, picked), localities: row.localities };
  }

  /**
   * The areas of a district, for narrowing a search to the neighbourhood.
   *
   * Names stay as India Post writes them — "Hubballi Vidyanagar", "Dharwad
   * Saptapur" — because one district can hold two towns, and the town is what
   * tells the two Vidyanagars apart. A coordinate, when sent, puts the nearest
   * areas first.
   */
  async areas(district: string, latitude?: number, longitude?: number): Promise<DistrictAreas> {
    const name = district.trim();
    if (name.length < 2 || name.length > 80) {
      throw new BadRequestError('INVALID_DISTRICT', 'Send the district name, e.g. Dharwad');
    }
    const hasPoint =
      latitude !== undefined &&
      longitude !== undefined &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      Math.abs(latitude) <= 90 &&
      Math.abs(longitude) <= 180;

    const areas = await this.repository.listAreas(
      name,
      hasPoint ? { latitude, longitude } : undefined,
    );
    return { district: toTitleCase(name), areas };
  }

  async suggest(query: string): Promise<PlaceSuggestion[]> {
    const trimmed = query.trim();
    if (trimmed.length < 2) return [];

    // A pincode is a place, not a prefix to search district names with.
    if (/^\d+$/.test(trimmed)) {
      if (trimmed.length < 6) return [];
      const row = await this.repository.findByPincode(trimmed);
      if (!row) return [];
      const place = toPlace(row);
      return [{ ...place, label: `${place.pincode} — ${place.city ?? place.district}, ${place.state}` }];
    }

    // Cities by the names people use, then districts, then the areas inside
    // them. Each place is offered once, under the first name that found it.
    const cities = citiesStartingWith(trimmed);
    const [cityRows, districtRows, areaRows] = await Promise.all([
      this.repository.findPlaces(cities.map((city) => city.pincode)),
      this.repository.searchDistricts(trimmed, MAX_SUGGESTIONS),
      this.repository.searchAreas(trimmed, MAX_SUGGESTIONS),
    ]);

    const named = cities.flatMap(({ name, pincode }) => {
      const row = cityRows.find((candidate) => candidate.pincode === pincode);
      if (!row) return [];
      const place = toPlace(row);
      const label = name === place.district ? name : `${name} (${place.district})`;
      return [{ ...place, city: name, label: `${label}, ${place.state}` }];
    });
    const isNamed = (place: Place) =>
      named.some((city) => city.district === place.district && city.state === place.state);
    const districts = districtRows
      // The district was picked, not the town its stand-in pincode is in.
      .map((row) => {
        const place = toPlace({ ...row, localities: [] });
        return { ...place, city: everydayCity({ ...row, pincode: '', localities: [] }) ?? place.district };
      })
      .filter((place) => !isNamed(place))
      .map((place) => ({ ...place, label: `${place.district}, ${place.state}` }));
    const offered = new Set([...named, ...districts].map((place) => place.pincode));
    const areas = areaRows
      .filter((row) => !offered.has(row.pincode))
      .map((row) => {
        const place = toPlace(row);
        return { ...place, label: `${row.area}, ${place.district}, ${place.state}` };
      });

    return [...named, ...districts, ...areas].slice(0, MAX_SUGGESTIONS);
  }

  async nearest(latitude: number, longitude: number): Promise<Place> {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      throw new BadRequestError('INVALID_COORDINATES', 'Send a numeric latitude and longitude');
    }
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      throw new BadRequestError('INVALID_COORDINATES', 'Those coordinates are not on Earth');
    }

    const row = await this.repository.findNearest(latitude, longitude);
    if (!row) {
      throw new NotFoundError('NO_NEARBY_PINCODE', 'We could not find a serviceable area near you');
    }
    return toPlace(row);
  }
}
