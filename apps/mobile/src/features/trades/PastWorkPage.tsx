import { router, Stack } from 'expo-router';
import { FlatList, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PortfolioItem, PublicProvider } from '@buybuild/contracts/types';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { Photo } from '@/features/ui/Photo';
import { PhotoTop } from '@/features/ui/PhotoTop';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { shareBusiness } from './BusinessHero';
import { InterestSent } from './InterestSent';
import { jobPlace, jobSaid, jobWords, workRows } from './pastWork';
import { tradeAndPlace } from './providerDisplay';
import { BusinessContact } from './BusinessContact';
import { useBusinessViewer } from './useProviders';
import { useSendInterest } from './useSendInterest';
import { WorkNeededSheet } from './WorkNeededSheet';

const TILE = 118;

const openJob = (listingCode: string, index: number) =>
  router.push({ pathname: '/services/[code]/photo', params: { code: listingCode, index } });

interface PastWorkPageProps {
  provider: PublicProvider;
  /** At least one, photos first. */
  work: readonly PortfolioItem[];
  onBack: () => void;
}

/** A business's own finished jobs, and the same two ways to reach it as its page has. */
export function PastWorkPage({ provider, work, onBack }: PastWorkPageProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { isScrolled, scrolling } = useScrolled();
  const interest = useSendInterest();
  const viewer = useBusinessViewer(provider.listingCode);
  const title = `Work by ${provider.businessName}`;

  if (interest.sent) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false, title: 'Interest sent' }} />
        <InterestSent {...interest.sent} pageOf={provider.listingCode} onClose={interest.close} />
      </>
    );
  }

  const [featured] = work;
  const rest = work.length - 1;
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const share = () =>
    void Share.share({
      message: shareBusiness(provider.businessName, provider.listingCode),
    }).catch(() => undefined);
  const { isSending, error } = interest.of(provider.listingCode);

  const header = (
    <View>
      <PhotoTop
        photo={imageUri(featured?.imageUrl, API_BASE_URL)}
        ratio={396 / 412}
        status="Past work"
        photoLabel={featured ? `${jobSaid(featured)}, open` : undefined}
        onPressPhoto={() => openJob(provider.listingCode, 0)}
        top={
          <View style={styles.buttons}>
            <RoundIconButton icon="chevronLeft" label="Back" onPress={onBack} />
            <RoundIconButton
              icon="share"
              label={`Share ${provider.businessName}`}
              onPress={share}
            />
          </View>
        }
      />
      <View style={[styles.intro, sides]}>
        <Text style={[textStyles.pageTitle, { color: c.ink }]} accessibilityRole="header">
          {title}
        </Text>
        <Text style={[textStyles.body, { color: c.ink }]}>{tradeAndPlace(provider)}</Text>
        {featured ? <Featured job={featured} /> : null}
        {rest > 0 ? (
          <Text
            style={[textStyles.titleSmall, styles.more, { color: c.ink }]}
            accessibilityRole="header"
          >
            {rest} more {rest === 1 ? 'job' : 'jobs'}
          </Text>
        ) : null}
      </View>
    </View>
  );

  const footer = (
    <View style={[styles.end, sides]}>
      <Text style={[textStyles.note, { color: c.muted }]}>
        The business added these photos. Our team has not checked them.
      </Text>
      {viewer === 'customer' ? (
        <View style={[styles.number, { backgroundColor: c.page }]}>
          <BusinessContact provider={provider} />
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <Stack.Screen options={{ headerShown: false, title }} />
      <FlatList
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.page}
        data={workRows(work)}
        keyExtractor={(row) => row[0]?.item.id ?? ''}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        renderItem={({ item: row }) => (
          <View style={[styles.row, sides]}>
            {row.map(({ item, index }) => (
              <JobTile
                key={item.id}
                job={item}
                onPress={() => openJob(provider.listingCode, index)}
              />
            ))}
            {/* Keeps a lone tile at half width. */}
            {row.length === 1 ? <View style={styles.grow} /> : null}
          </View>
        )}
      />
      <StatusBarCover isShown={isScrolled} />
      {viewer === 'owner' ? null : (
        <StickyAction>
          <View style={styles.action}>
            <Button
              label="I’m interested"
              isLoading={isSending || viewer === 'unknown'}
              onPress={() => interest.send(provider)}
            />
            <Text
              style={[textStyles.note, styles.centre, { color: error ? c.danger : c.muted }]}
              accessibilityRole={error ? 'alert' : undefined}
            >
              {error ?? 'They see that someone is interested, never who'}
            </Text>
          </View>
        </StickyAction>
      )}
      <WorkNeededSheet interest={interest} />
    </View>
  );
}

/** The first job in full: the only one whose words stand on this page. */
function Featured({ job }: { job: PortfolioItem }) {
  const c = useColors();
  const words = jobWords(job);
  return (
    <View style={[styles.featured, { backgroundColor: c.page }]}>
      <View style={styles.featuredTop}>
        <Text
          style={[textStyles.heading, styles.grow, { color: c.ink }]}
          accessibilityRole="header"
        >
          {job.title}
        </Text>
        <Badge label={String(job.year)} tone="tint" />
      </View>
      {words ? <Text style={[textStyles.note, { color: c.ink }]}>{words}</Text> : null}
      {job.description ? (
        <Text style={[textStyles.body, styles.description, { color: c.ink }]} selectable>
          {job.description}
        </Text>
      ) : null}
    </View>
  );
}

function JobTile({ job, onPress }: { job: PortfolioItem; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={jobSaid(job)}
      style={({ pressed }) => [styles.tile, { backgroundColor: c.page }, pressed && styles.pressed]}
    >
      <View style={styles.tilePhoto}>
        <Photo source={imageUri(job.imageUrl, API_BASE_URL)} emptyColor={c.tint} />
      </View>
      <View style={styles.tileWords}>
        <Text style={[textStyles.labelSmall, { color: c.ink }]}>{job.title}</Text>
        <Text style={[textStyles.caption, { color: c.muted }]}>{jobPlace(job)}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 24 },
  buttons: { flex: 1, flexDirection: 'row', justifyContent: 'space-between' },
  intro: { paddingTop: 14, gap: 6 },
  featured: {
    marginTop: 12,
    padding: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  featuredTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  grow: { flex: 1 },
  description: { marginTop: 8 },
  more: { marginTop: 20 },
  row: { paddingTop: 12, flexDirection: 'row', gap: 12 },
  tile: { flex: 1, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  tilePhoto: { height: TILE * scale },
  tileWords: { padding: 12, gap: 2 },
  end: { paddingTop: 14, gap: 20 },
  number: {
    paddingHorizontal: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  action: { gap: 6 },
  centre: { textAlign: 'center' },
  pressed: { opacity: 0.75 },
});
