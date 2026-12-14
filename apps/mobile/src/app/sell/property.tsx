import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { DraftWizard } from '@/features/estate/post/DraftWizard';
import { useSession } from '@/lib/sessionContext';

/** A listing id as the server makes them; anything else in the link is ignored. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Post a property (screen 8): a full-screen modal; Close is the root stack's.
 * The listing is a draft on the account from the first step, so sign in
 * first. `?draft=<id>` (a draft row in My listings) carries on that draft.
 */
export default function PostProperty() {
  const { user, isRestoring } = useSession();
  const { draft } = useLocalSearchParams<{ draft?: string }>();
  if (isRestoring) return null;
  const draftId = typeof draft === 'string' && UUID.test(draft) ? draft : undefined;
  if (!user) {
    const next = draftId ? `/sell/property?draft=${draftId}` : '/sell/property';
    return <Redirect href={`/auth?next=${encodeURIComponent(next)}`} />;
  }
  return (
    <>
      <Stack.Screen options={{ title: 'Post your property' }} />
      {/* Keyed by the draft, so opening another one starts the wizard afresh. */}
      <DraftWizard key={draftId ?? 'newest'} draftId={draftId} accountPhone={user.phone} />
    </>
  );
}
