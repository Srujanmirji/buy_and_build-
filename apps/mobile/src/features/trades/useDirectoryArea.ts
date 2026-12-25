import { router, useLocalSearchParams } from 'expo-router';
import { useLocation } from '@/features/location/locationStore';
import { areaParams, pickedAreas } from './areaFilter';
import { useSearchArea } from './useProviders';

/**
 * Where the directory looks, for Services' Home and Search: the buyer's own
 * district once their pincode is known, or every area. "Every area" is kept in
 * the route as the pincode it was asked for, so a new pincode shows its own
 * district again.
 */
export function useDirectoryArea() {
  const { pincode } = useLocation();
  const { all, areas, areasIn } = useLocalSearchParams<{ all?: string; areas?: string; areasIn?: string }>();
  const isAll = pincode !== null && all === pincode;
  const area = useSearchArea(pincode, isAll);
  const isEverywhere = area.isReady && area.city === null;

  return {
    ...area,
    pincode,
    isAll,
    /** For a route that carries the choice to the other screen. */
    all: isAll ? pincode : '',
    /** What the place at the top says. */
    place: isEverywhere ? 'All areas' : (area.city ?? `Near ${pincode}`),
    /** Neighbourhoods chosen inside the district. */
    areas: pickedAreas(areas, areasIn, area.city),
    setAreas: (next: readonly string[]) => router.setParams(areaParams(next, area.city)),
    setAll: (next: boolean) => router.setParams({ all: next ? (pincode ?? '') : '' }),
  };
}

export type DirectoryArea = ReturnType<typeof useDirectoryArea>;
