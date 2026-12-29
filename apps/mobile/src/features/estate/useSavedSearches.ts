import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SavedSearch } from '@buybuild/contracts/types';
import { createSavedSearch, deleteSavedSearch, listSavedSearches } from './savedSearches.client';

export function useSavedSearches(userId: string | null) {
  return useQuery({
    queryKey: ['saved-searches', userId],
    queryFn: listSavedSearches,
    enabled: userId !== null,
  });
}

/** Save and remove, each refreshing the list so every screen agrees. A removed one leaves it at once, and is back if the server says no. */
export function useSavedSearchActions(userId: string | null) {
  const queryClient = useQueryClient();
  const list = { queryKey: ['saved-searches', userId] };
  const refresh = () => queryClient.invalidateQueries(list);
  return {
    save: useMutation({ mutationFn: createSavedSearch, onSuccess: refresh }),
    remove: useMutation({
      mutationFn: deleteSavedSearch,
      onMutate: async (id) => {
        await queryClient.cancelQueries(list);
        const before = queryClient.getQueryData<SavedSearch[]>(list.queryKey);
        queryClient.setQueryData<SavedSearch[]>(list.queryKey, (searches) =>
          searches?.filter((search) => search.id !== id),
        );
        return { before };
      },
      onError: (_error, _id, context) => {
        if (context?.before) queryClient.setQueryData(list.queryKey, context.before);
      },
      onSettled: refresh,
    }),
  };
}
