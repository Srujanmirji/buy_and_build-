import { useState } from 'react';
import { router } from 'expo-router';
import { AccessibilityInfo, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { OwnProvider, PortfolioItem } from '@buybuild/contracts/types';
import { useBlockedGate } from '@/features/account/BlockedSheet';
import { RefreshError } from '@/features/estate/RefreshError';
import { Button } from '@/features/ui/Button';
import { ConfirmSheet } from '@/features/ui/ConfirmSheet';
import { Icon } from '@/features/ui/Icon';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Photo } from '@/features/ui/Photo';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, radius, refreshColors, scale, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { canOpenProfile } from './myBusinesses';
import { backToBusiness } from './OwnedBusiness';
import { jobCount, jobSaid, jobWords } from './pastWork';
import { useMyWork, useRemoveWork } from './useOwnerPages';
import { MAX_JOBS } from './jobForm';

const LIFT = 60;

/** The finished jobs on your business's page: add one, or take one away. */
export function WorkList({ business }: { business: OwnProvider }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottom = useBottomInset();
  const { user } = useSession();
  const { data, error, refetch, isRefetching } = useMyWork(user?.id ?? null, business.id);
  const remove = useRemoveWork();
  const gate = useBlockedGate();
  // The job is kept after closing, so the sheet can slide away with its words.
  const [asking, setAsking] = useState<PortfolioItem | null>(null);
  const [isAsking, setOpen] = useState(false);
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const jobs = data ?? [];
  const hasJobs = jobs.length > 0;
  const add = () => router.push(`/sell/add-job/${business.listingCode}`);

  const ask = (job: PortfolioItem) => {
    if (gate.stop()) return;
    remove.reset();
    setAsking(job);
    setOpen(true);
  };
  const confirm = () => {
    if (!asking) return;
    remove.mutate(asking.id, {
      onSuccess: () => {
        setOpen(false);
        AccessibilityInfo.announceForAccessibility('Job removed.');
      },
    });
  };

  const header = (
    <View style={hasJobs && styles.header}>
      <ScreenHeader
        leading="back"
        onLeading={backToBusiness}
        title="Photos of your work"
        subtitle="Customers see these on your business page."
        tone="services"
        overlap={hasJobs ? LIFT : 0}
      />
      {hasJobs ? (
        <View style={sides}>
          <OverlapCard lift={LIFT}>
            <View style={styles.card}>
              <View style={styles.count}>
                <View style={[styles.mark, { backgroundColor: c.services }]}>
                  <Icon name="image" size={28} color={c.ink} />
                </View>
                <View style={styles.grow}>
                  <Text
                    style={[textStyles.titleSmall, { color: c.ink }]}
                    accessibilityRole="header"
                  >
                    {jobCount(jobs.length)} added
                  </Text>
                  <Text style={[textStyles.bodySmall, { color: c.muted }]}>
                    You can add up to {MAX_JOBS}.
                  </Text>
                </View>
              </View>
              {jobs.length < MAX_JOBS ? (
                <Button label="Add a finished job" icon="plus" onPress={add} />
              ) : null}
              {canOpenProfile(business.status) ? null : (
                <Text style={[textStyles.note, { color: c.muted }]}>
                  Your business is not live, so these photos show once it is.
                </Text>
              )}
            </View>
          </OverlapCard>
        </View>
      ) : null}
    </View>
  );

  const empty = error ? (
    <LoadFailed
      error={error}
      title="Couldn’t load your work"
      tone="services"
      onRetry={() => void refetch()}
    />
  ) : !data ? (
    <View style={[styles.loading, sides]}>
      <LoadingSkeleton label="Loading your work" variant="row" />
    </View>
  ) : (
    <ScreenState
      kind="empty"
      tone="services"
      title="No jobs added yet"
      message="Add a finished job, so customers can see your work on your business page."
      action={{ label: 'Add a finished job', onPress: add }}
    />
  );

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.page, { paddingBottom: 24 + bottom }]}
        refreshControl={
          <RefreshControl
            {...refreshColors}
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
          />
        }
        data={jobs}
        keyExtractor={(job) => job.id}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={
          hasJobs && error ? (
            <View style={[styles.item, sides]}>
              <RefreshError message={error.message} onRetry={() => void refetch()} />
            </View>
          ) : null
        }
        renderItem={({ item, index }) => (
          <View style={[styles.item, sides]}>
            <Job job={item} isFirst={index === 0} onRemove={() => ask(item)} />
          </View>
        )}
      />
      <StatusBarCover tone="services" />
      {gate.sheet}
      <ConfirmSheet
        isVisible={isAsking}
        title="Remove this job?"
        message={`“${asking?.title ?? ''}” and its photo will be taken off your business page. This cannot be undone.`}
        confirmLabel="Remove"
        isDestructive
        isLoading={remove.isPending}
        error={remove.error?.message}
        onConfirm={confirm}
        onClose={() => setOpen(false)}
      />
    </View>
  );
}

/** The first job with a photo is drawn large; the rest sit beside their words. */
function Job({
  job,
  isFirst,
  onRemove,
}: {
  job: PortfolioItem;
  isFirst: boolean;
  onRemove: () => void;
}) {
  const c = useColors();
  const photo = imageUri(job.imageUrl, API_BASE_URL);
  const isLarge = isFirst && photo !== null;
  const words = [jobWords(job), job.year].filter(Boolean).join(', ');
  const title = (
    <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
      {job.title}
    </Text>
  );
  const about = <Text style={[textStyles.note, { color: c.muted }]}>{words}</Text>;
  const remove = (
    <Button
      label="Remove"
      accessibilityLabel={`Remove ${jobSaid(job)}`}
      variant="destructive"
      size="small"
      isStretched
      onPress={onRemove}
    />
  );
  const picture = <Photo source={photo} emptyColor={c.servicesPale} />;
  const box = [styles.job, { backgroundColor: c.page, borderColor: c.line }];

  if (isLarge) {
    return (
      <View style={[box, styles.large]}>
        <View style={styles.wide}>{picture}</View>
        <View style={styles.largeWords}>
          {title}
          {/* Side by side; large text drops the button under the words. */}
          <View style={styles.foot}>
            <View style={styles.about}>{about}</View>
            <View style={styles.beside}>{remove}</View>
          </View>
        </View>
      </View>
    );
  }
  return (
    <View style={[box, styles.row]}>
      <View style={styles.side}>{picture}</View>
      <View style={styles.rowWords}>
        {title}
        {about}
        <View style={styles.remove}>{remove}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1 },
  header: { paddingBottom: 4 },
  card: { gap: 14 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  mark: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  grow: { flex: 1 },
  loading: { paddingTop: 24 },
  item: { paddingTop: 12 },
  job: { borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  large: { overflow: 'hidden' },
  row: { flexDirection: 'row', gap: 14, padding: 12 },
  wide: { height: 212 * scale },
  foot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  about: { flexGrow: 1, flexBasis: 160 },
  beside: { flexGrow: 1, minWidth: 104 },
  side: {
    width: 124 * scale,
    minHeight: 132 * scale,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  largeWords: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 4 },
  rowWords: { flex: 1, gap: 2 },
  remove: { marginTop: 'auto', paddingTop: 8 },
});
