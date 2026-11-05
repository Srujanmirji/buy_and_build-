import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createSavedSearch, deleteSavedSearch, listSavedSearches } from './savedSearches.client';

export function useSavedSearches(userId: string | null) {
  return useQuery({
    queryKey: ['saved-searches', userId],
    queryFn: listSavedSearches,
    enabled: userId !== null,
  });
}

/** Save and remove, each refreshing the list so every screen agrees. */
export function useSavedSearchActions(userId: string | null) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['saved-searches', userId] });
  return {
    save: useMutation({ mutationFn: createSavedSearch, onSuccess: refresh }),
    remove: useMutation({ mutationFn: deleteSavedSearch, onSuccess: refresh }),
  };
}
