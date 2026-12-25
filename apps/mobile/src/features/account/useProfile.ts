import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UpdateProfileRequest } from '@buybuild/contracts/types';
import { useSession } from '@/lib/sessionContext';
import { getProfile, updateProfile } from './account.client';

export function useProfile(userId: string | null) {
  const { user, setUser } = useSession();
  const query = useQuery({
    queryKey: ['profile', userId],
    queryFn: getProfile,
    enabled: userId !== null,
  });
  // The session's copy of the number can miss a change whose reply never arrived.
  const phone = query.data?.id === user?.id ? query.data?.phone : undefined;
  useEffect(() => {
    if (user && phone && user.phone !== phone) setUser({ ...user, phone });
    // Only a new answer from the server moves it, never a change of the session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone]);
  return query;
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
          buyerRole: profile.buyerRole,
        });
      }
    },
  });
}
