import { Redirect, Stack } from 'expo-router';
import { DraftWizard } from '@/features/estate/post/DraftWizard';
import { useSession } from '@/lib/sessionContext';

/**
 * Post a property on a server draft (mobile posting M1). Development builds
 * only until every step is here: a release build goes to the live wizard.
 */
export default function PostPropertyDraft() {
  const { user, isRestoring } = useSession();
  if (!__DEV__) return <Redirect href="/sell/property" />;
  if (isRestoring) return null;
  // Drafts belong to an account: sign in first, then come straight back.
  if (!user) return <Redirect href="/auth?next=%2Fsell%2Fproperty-draft" />;
  return (
    <>
      <Stack.Screen options={{ title: 'Post your property' }} />
      <DraftWizard />
    </>
  );
}
