import { useEffect, useState } from 'react';
import { zSellerApplicationStatus } from '@buybuild/contracts/schemas';
import { useSession } from '../stores/session.store';
import { apiFetch } from '../api/api-origin';

/** Who was asked about and what came back, so moving between pages asks once. */
let known: { userId: string; isApproved: Promise<boolean> } | null = null;

async function ask(): Promise<boolean> {
  const response = await apiFetch('/v1/seller/applications/mine', { credentials: 'include' });
  if (!response.ok) throw new Error('Could not check the seller application.');
  const parsed = zSellerApplicationStatus.nullable().safeParse(await response.json());
  return parsed.success && parsed.data?.status === 'approved';
}

/**
 * Whether the signed-in account has a shop to open: a link shown only then.
 *
 * `isWanted` holds the question until somebody could see the answer, so the
 * menu does not ask for every visitor on every page. A "no" is asked again on
 * the next mount, because approval can come at any time.
 */
export function useIsApprovedSeller(isWanted = true): boolean {
  const userId = useSession()?.user.id ?? null;
  const [approvedId, setApprovedId] = useState<string | null>(null);

  useEffect(() => {
    if (userId === null || !isWanted) return;
    let isCurrent = true;
    if (known?.userId !== userId) known = { userId, isApproved: ask() };
    const asked = known;
    asked.isApproved
      .then((isApproved) => {
        if (!isApproved && known === asked) known = null;
        if (isCurrent) setApprovedId(isApproved ? userId : null);
      })
      .catch(() => {
        // No link is better than one to a page that refuses; asked again next time.
        if (known === asked) known = null;
      });
    return () => {
      isCurrent = false;
    };
  }, [userId, isWanted]);

  return userId !== null && approvedId === userId;
}

export function resetApprovedSellerForTests(): void {
  known = null;
}
