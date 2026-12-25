import { useState } from 'react';
import { Redirect, router, useSegments } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { UserProfile } from '@buybuild/contracts/types';
import { EditProfileForm } from '@/features/account/EditProfileForm';
import { useProfile } from '@/features/account/useProfile';
import { accountPath } from '@/features/navigation/sections';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { useSession } from '@/lib/sessionContext';
import { pageEdge } from '@/lib/theme';

/**
 * Edit profile. A page of one thing, so it has no tab bar. Once a profile has
 * loaded the form keeps it: a session that ends must not drop what was typed.
 */
export default function EditProfile() {
  const { user, isRestoring, uncheckedReason } = useSession();
  const segments = useSegments();
  const profile = useProfile(user?.id ?? null);
  const [loaded, setLoaded] = useState<UserProfile | null>(null);

  // Someone else signed in over the form: theirs replaces it.
  if (loaded && user && user.id !== loaded.id) setLoaded(null);
  else if (!loaded && profile.data) setLoaded(profile.data);

  if (loaded) {
    return (
      <EditProfileForm
        key={loaded.id}
        profile={loaded}
        onDone={() => (router.canGoBack() ? router.back() : router.replace(accountPath(segments)))}
        onChangeNumber={() => router.push('/change-number')}
        onSignIn={() => router.push(`/auth?next=${encodeURIComponent('/profile')}`)}
      />
    );
  }
  if (!isRestoring && !user && uncheckedReason === null)
    return <Redirect href={accountPath(segments)} />;

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic">
      <ScreenHeader tone="properties" leading="back" title="Your details" />
      {uncheckedReason !== null ? (
        <SessionUnchecked />
      ) : profile.error ? (
        <LoadFailed
          error={profile.error}
          title="Couldn’t load your profile"
          onRetry={() => void profile.refetch()}
        />
      ) : (
        <View style={styles.loading}>
          <LoadingSkeleton label="Loading your details" variant="row" count={3} />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loading: { paddingHorizontal: pageEdge, paddingTop: 12 },
});
