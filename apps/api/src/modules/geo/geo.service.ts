import type { DistrictAreas, PincodePlace, Place, PlaceSuggestion } from '@buybuild/contracts/types';

import { BadRequestError, NotFoundError } from '../../platform/http/app-error.js';
import type { GeoRepository } from './geo.repository.js';

type Repository = Pick<GeoRepository, 'findByPincode' | 'findNearest' | 'listAreas' | 'searchDistricts'>;

// Any place row; the pincode lookup's extra localities are mapped separately.
type PlaceRow = Omit<NonNullable<Awaited<ReturnType<GeoRepository['findByPincode']>>>, 'localities'>;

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

function toPlace(row: PlaceRow): Place {
  return {
    pincode: row.pincode,
    district: toTitleCase(row.district),
    state: toTitleCase(row.state),
    latitude: row.latitude,
    longitude: row.longitude,
    isDeliverable: row.isDeliverable,
  };
}

export class GeoService {
  constructor(private readonly repository: Repository) {}

  async lookupPincode(pincode: string): Promise<PincodePlace> {
    const row = await this.repository.findByPincode(pincode);
    if (!row) throw new NotFoundError('PINCODE_NOT_FOUND', 'We do not recognise that pincode');
    return { ...toPlace(row), localities: row.localities };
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
      return [{ ...place, label: `${place.pincode} — ${place.district}, ${place.state}` }];
    }

    return (await this.repository.searchDistricts(trimmed)).map((row) => ({
      pincode: row.pincode,
      district: toTitleCase(row.district),
      state: toTitleCase(row.state),
      latitude: row.latitude === null ? null : Number(row.latitude),
      longitude: row.longitude === null ? null : Number(row.longitude),
      isDeliverable: true,
      label: `${toTitleCase(row.district)}, ${toTitleCase(row.state)}`,
    }));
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
