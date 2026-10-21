import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UpdateProfileRequest } from '@buybuild/contracts/types';
import { useSession } from '@/lib/sessionContext';
import { getProfile, updateProfile } from './account.client';

export function useProfile(userId: string | null) {
  return useQuery({
    queryKey: ['profile', userId],
    queryFn: getProfile,
    enabled: userId !== null,
  });
}

/**
 * Saves, then tells the rest of the app.
 *
 * The session copy of the user is updated too, because other screens read it:
 * the catalogue falls back to the account's pincode, so changing it here is
 * what changes which sellers deliver to you — without a sign-out to notice.
 */
export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const { user, setUser } = useSession();

  return useMutation({
    mutationFn: (patch: UpdateProfileRequest) => updateProfile(patch),
    onSuccess: (profile) => {
      queryClient.setQueryData(['profile', profile.id], profile);
      // The session may have changed while this was in flight.
      if (user && user.id === profile.id) {
        setUser({
          ...user,
          fullName: profile.fullName,
          pincode: profile.pincode,
          buyerRole: profile.buyerRole ?? undefined,
        });
      }
    },
  });
}
