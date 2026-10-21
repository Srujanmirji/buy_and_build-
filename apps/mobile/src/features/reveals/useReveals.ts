import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SubjectType } from './contactState';
import { fetchContactReveals, revealContact } from './reveals.client';

/** Only asked for when somebody is signed in — signed out it is a 401. */
export function useContactReveals(userId: string | null) {
  return useQuery({
    queryKey: ['contact-reveals', userId],
    queryFn: fetchContactReveals,
    enabled: userId !== null,
  });
}

/**
 * Revealing changes the allowance either way — one fewer on success, and a
 * refusal means the count the screen showed was stale — so both refresh it.
 */
export function useRevealContact() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['contact-reveals'] });

  return useMutation({
    mutationFn: (subject: { subjectType: SubjectType; subjectCode: string }) =>
      revealContact(subject.subjectType, subject.subjectCode),
    onSuccess: refresh,
    onError: refresh,
  });
}
