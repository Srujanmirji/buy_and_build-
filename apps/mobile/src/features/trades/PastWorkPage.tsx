import { router, Stack } from 'expo-router';
import { FlatList, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PortfolioItem, PublicProvider } from '@buybuild/contracts/types';
import { ContactPanel } from '@/features/reveals/ContactPanel';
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
import { jobPlace, jobSaid, jobWords, mosaicRows } from './pastWork';
import { tradeAndPlace } from './providerDisplay';
import { useBusinessViewer } from './useProviders';
import { useSendInterest } from './useSendInterest';
import { WorkNeededSheet } from './WorkNeededSheet';

const TILE = 168;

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
        <InterestSent {...interest.sent} onClose={interest.close} />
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
        <View style={[styles.number, { borderColor: c.line }]}>
          <ContactPanel
            subjectType="provider"
            subjectCode={provider.listingCode}
            who="this business"
            isQuiet
          />
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ headerShown: false, title }} />
      <FlatList
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.page}
        data={mosaicRows(work)}
        keyExtractor={(row) => row[0]?.item.id ?? ''}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        renderItem={({ item: row }) => (
          <View style={[styles.row, sides]}>
            <Mosaic row={row} listingCode={provider.listingCode} />
          </View>
        )}
      />
      <StatusBarCover isShown={isScrolled} tone="services" />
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
    <View style={[styles.featured, { backgroundColor: c.servicesPale }]}>
      <View style={styles.featuredTop}>
        <Text
          style={[textStyles.heading, styles.grow, { color: c.ink }]}
          accessibilityRole="header"
        >
          {job.title}
        </Text>
        <Badge label={String(job.year)} />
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

type Row = ReturnType<typeof mosaicRows<PortfolioItem>>[number];

/** As drawn: one tall on the left and two stacked beside it; one or two stand side by side. */
function Mosaic({ row, listingCode }: { row: Row; listingCode: string }) {
  const tile = ({ item, index }: Row[number]) => (
    <JobTile key={item.id} job={item} onPress={() => openJob(listingCode, index)} />
  );
  const [first, ...others] = row;
  // Each stands in a column of its own, so it can still grow with its words.
  const column = (each: Row[number]) => (
    <View key={each.item.id} style={styles.column}>
      {tile(each)}
    </View>
  );
  if (row.length < 3) return <View style={styles.columns}>{row.map(column)}</View>;
  return (
    <View style={styles.columns}>
      {first ? column(first) : null}
      <View style={styles.stack}>{others.map(tile)}</View>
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
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <Photo source={imageUri(job.imageUrl, API_BASE_URL)} emptyColor={c.servicesPale} />
      <View style={[styles.plate, { backgroundColor: c.overPhoto }]}>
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
    padding: 16,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  featuredTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  grow: { flex: 1 },
  description: { marginTop: 8 },
  more: { marginTop: 26, marginBottom: 6 },
  row: { paddingTop: 12 },
  columns: { flexDirection: 'row', gap: 12 },
  column: { flex: 1 },
  stack: { flex: 1, gap: 12 },
  // Grows with its words: the plate stands in the flow, the photo behind it.
  tile: {
    flexGrow: 1,
    minHeight: TILE * scale,
    justifyContent: 'flex-end',
    padding: 8,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  plate: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.segment,
    borderCurve: 'continuous',
  },
  end: { paddingTop: 14, gap: 20 },
  number: {
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  action: { gap: 6 },
  centre: { textAlign: 'center' },
  pressed: { opacity: 0.75 },
});
