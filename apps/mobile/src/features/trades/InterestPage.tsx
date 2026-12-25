import { RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { OwnProvider } from '@buybuild/contracts/types';
import { RefreshError } from '@/features/estate/RefreshError';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, radius, refreshColors } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { shareBusiness } from './BusinessHero';
import { InterestSummary } from './InterestSummary';
import { canOpenProfile } from './myBusinesses';
import { backToBusiness } from './OwnedBusiness';
import { hasNoInterest } from './ownerInterest';
import { jobCount } from './pastWork';
import { useInterestSummary, useMyWork } from './useOwnerPages';

const LIFT = 56;

/** How many are interested in one of your businesses, in what, and from where. */
export function InterestPage({ business }: { business: OwnProvider }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottom = useBottomInset();
  const { user } = useSession();
  const { data, error, refetch, isRefetching } = useInterestSummary(
    user?.id ?? null,
    business.listingCode,
  );
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const isLive = canOpenProfile(business.status);
  const isEmpty = data !== undefined && hasNoInterest(data);
  const work = useMyWork(user?.id ?? null, business.id);
  const share = () =>
    void Share.share({
      message: shareBusiness(business.businessName, business.listingCode),
    }).catch(() => undefined);

  const content = () => {
    if (!data) {
      return error ? (
        <LoadFailed
          error={error}
          title="Couldn’t load interest"
          tone="services"
          onRetry={() => void refetch()}
        />
      ) : (
        <View style={[styles.loading, sides]}>
          <LoadingSkeleton label="Loading interest" variant="row" />
        </View>
      );
    }
    if (hasNoInterest(data)) {
      return (
        <ScreenState
          kind="empty"
          tone="services"
          title="No interest lately"
          message="No one has tapped “I’m interested” in the last 60 days. Share your listing and add photos of your work to get noticed."
          action={isLive ? { label: 'Share your business', onPress: share } : undefined}
        />
      );
    }
    return (
      <View style={sides}>
        <InterestSummary summary={data} business={business} />
      </View>
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 24 + bottom }}
        refreshControl={
          <RefreshControl
            {...refreshColors}
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
          />
        }
      >
        <ScreenHeader
          leading="back"
          onLeading={backToBusiness}
          title="Interest in your business"
          subtitle={business.businessName}
          tone="services"
          overlap={data && !isEmpty ? LIFT : 0}
        />
        <View style={data && !isEmpty && styles.lifted}>{content()}</View>
        <View style={[styles.after, sides]}>
          {data && error ? (
            <RefreshError message={error.message} onRetry={() => void refetch()} />
          ) : null}
          <View style={[styles.rows, { backgroundColor: c.page, borderColor: c.line }]}>
            <DisclosureRow
              title="Photos of your work"
              value={work.data ? jobCount(work.data.length) : undefined}
              onPress={() => router.push(`/sell/work/${business.listingCode}`)}
            />
            {isLive ? (
              <View style={[styles.divided, { borderColor: c.line }]}>
                <DisclosureRow
                  title="See your page"
                  onPress={() => router.push(`/services/${business.listingCode}`)}
                />
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>
      <StatusBarCover tone="services" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  lifted: { marginTop: -LIFT },
  loading: { paddingTop: 24 },
  after: { marginTop: 14, gap: 14 },
  divided: { borderTopWidth: 1 },
  rows: {
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
});
