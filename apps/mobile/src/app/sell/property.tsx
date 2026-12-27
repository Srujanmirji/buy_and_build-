import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { BlockedPage } from '@/features/account/BlockedPage';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { DraftWizard } from '@/features/estate/post/DraftWizard';
import { asDraftKind, asDraftStep } from '@/features/estate/post/draftFlow';
import { ownListingHref } from '@/features/estate/ownListingCard';
import { readPostAgainNotice } from '@/features/estate/post/editFlow';
import { useSession } from '@/lib/sessionContext';

/** A listing id as the server makes them; anything else in the link is ignored. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idFrom = (value: unknown) =>
  typeof value === 'string' && UUID.test(value) ? value : undefined;

/**
 * Post a property (screens 31 to 37): a full-screen modal; the wizard draws its own Back and Close.
 * The listing is a draft on the account from the first step, so sign in
 * first. `?draft=<id>` (a draft row in My listings) carries on that draft;
 * `?edit=<id>` edits a posted listing; `?again=<code>&reason=…` marks a draft
 * started from a taken-down listing (Post again); `&step=photos` opens at that step;
 * `?kind=plot` is the kind a new form starts with.
 */
export default function PostProperty() {
  const { user, isRestoring } = useSession();
  const params = useLocalSearchParams<{
    draft?: string;
    edit?: string;
    again?: string;
    reason?: string;
    step?: string;
    kind?: string;
  }>();
  const block = useAccountBlock();
  if (isRestoring) return null;
  const editId = idFrom(params.edit);
  const draftId = editId ? undefined : idFrom(params.draft);
  const startStep = asDraftStep(params.step);
  if (!user) {
    const next = editId
      ? ownListingHref(editId, 'published', startStep)
      : draftId
        ? ownListingHref(draftId, 'draft', startStep)
        : '/sell/property';
    return <Redirect href={`/auth?next=${encodeURIComponent(next)}`} />;
  }
  if (block) return <BlockedPage block={block} leading="close" />;
  return (
    <>
      {/* No swipe out: the wizard's own Back and Close ask before losing work. */}
      <Stack.Screen
        options={{
          title: editId ? 'Edit your listing' : 'Post your property',
          headerShown: false,
          gestureEnabled: false,
        }}
      />
      {/* Keyed by the draft, so opening another one starts the wizard afresh. */}
      <DraftWizard
        key={editId ? `edit-${editId}` : (draftId ?? 'newest')}
        draftId={draftId}
        editId={editId}
        startStep={startStep}
        startKind={asDraftKind(params.kind)}
        postAgain={draftId ? readPostAgainNotice(params.again, params.reason) : null}
        accountPhone={user.phone}
      />
    </>
  );
}
