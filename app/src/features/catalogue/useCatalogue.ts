import { useQuery } from '@tanstack/react-query';
import { useLocation } from '@/features/location/locationStore';
import { listSkus } from './catalogue.client';

/**
 * The catalogue, for wherever the buyer is.
 *
 * One hook rather than four `useQuery` calls, because the pincode belongs in
 * the cache key: four screens sharing the key `['catalogue']` would serve each
 * other a shelf from a different town, and the cart would price against it.
 */
export function useCatalogue() {
  const { pincode } = useLocation();

  return useQuery({
    queryKey: ['catalogue', pincode],
    queryFn: () => listSkus(pincode),
  });
}
