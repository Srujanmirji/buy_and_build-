import { useCallback, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { usePlaces } from '@/features/estate/useListings';
import { isCityAddress, resolveCity, type ChosenCity } from './city';
import { createCityStore } from './cityStore';

const store = createCityStore(SecureStore, 'chosen_city');
const CHOSEN_KEY = ['chosen-city'];

/**
 * The city Home and Discover are about, kept across launches. `param` is a
 * link's `city`: it is taken once as the choice and cleared, so that an old
 * address never brings back a city the person has since left.
 */
export function useCity(param?: string) {
  const queryClient = useQueryClient();
  // This screen's own route: the router's would be whichever screen is in front.
  const navigation = useNavigation<{ setParams: (params: { city: string | undefined }) => void }>();
  const chosen = useQuery({ queryKey: CHOSEN_KEY, queryFn: store.read, staleTime: Infinity, gcTime: Infinity });
  const places = usePlaces();
  const city = resolveCity(param, chosen.data ?? null, places.data);
  // Waits for both, so the busiest city never shows first. A choice already kept needs no list.
  const isReady = !chosen.isPending && (!places.isPending || (!param && chosen.data !== null));

  const choose = useCallback(
    ({ name, state }: ChosenCity) => {
      queryClient.setQueryData<ChosenCity>(CHOSEN_KEY, { name, state });
      // If the phone cannot keep it, the choice still holds until the app closes.
      store.save({ name, state }).catch(() => undefined);
    },
    [queryClient],
  );

  const { name, state } = city;
  useEffect(() => {
    if (!param || !isReady) return;
    // A link that names no city must not turn the fallback into somebody's choice.
    if (isCityAddress(param)) choose({ name, state });
    navigation.setParams({ city: undefined });
  }, [param, isReady, name, state, choose, navigation]);

  // `chosen` is null for someone who never chose: `city` is then a stand-in.
  return { city, isReady, choose, places, chosen: chosen.data ?? null, isChosenRead: !chosen.isPending };
}
