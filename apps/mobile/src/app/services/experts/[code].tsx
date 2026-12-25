import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ExpertProfile } from '@/features/experts/ExpertProfile';
import { useProfessional } from '@/features/experts/useExperts';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { ApiError } from '@/lib/api';
import { pageEdge } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

const PAGE_END = 24;

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/experts'));

/** One expert's page, or why there is none: still loading, not listed, or not reached. */
export default function ExpertPage() {
  const c = useColors();
  const bottomInset = useBottomInset();
  const { code } = useLocalSearchParams<{ code: string }>();
  const expert = useProfessional(code ?? '');
  const isNotFound = expert.error instanceof ApiError && expert.error.status === 404;
  const profile = expert.data?.profile;

  if (expert.data && !isNotFound) {
    // Listed, but not as an expert: the business's own page is theirs.
    if (!profile?.isExpert)
      return (
        <Redirect
          href={{
            pathname: '/services/[code]',
            params: { code: expert.data.provider.listingCode },
          }}
        />
      );
    return (
      <>
        <Stack.Screen options={{ headerShown: false, title: expert.data.provider.businessName }} />
        <ExpertProfile
          key={expert.data.provider.listingCode}
          {...expert.data}
          profile={profile}
          onBack={goBack}
        />
      </>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ headerShown: false, title: 'Expert' }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.state, { paddingBottom: PAGE_END + bottomInset }]}
      >
        <ScreenHeader leading="back" onLeading={goBack} />
        {expert.isPending ? (
          <View style={styles.loading}>
            <LoadingSkeleton label="Loading this expert" variant="full" count={2} />
          </View>
        ) : isNotFound ? (
          <ScreenState
            kind="empty"
            tone="services"
            icon="briefcase"
            title="This expert is no longer listed"
            message="Search for another one by kind of expert."
            action={{
              label: 'See all experts',
              onPress: () => router.dismissTo('/experts', { withAnchor: true }),
            }}
          />
        ) : expert.error ? (
          <LoadFailed
            error={expert.error}
            title="Couldn’t load this expert"
            tone="services"
            onRetry={() => void expert.refetch()}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  state: { flexGrow: 1 },
  loading: { paddingHorizontal: pageEdge },
});
