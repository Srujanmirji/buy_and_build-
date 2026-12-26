import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { UnavailableListing } from '@buybuild/contracts/types';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { Icon, type IconName } from '@/features/ui/Icon';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { StickyAction } from '@/features/ui/StickyAction';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { unavailableCopy } from '../listingPage';
import { EMPTY_FILTERS } from '../searchFilters';
import { toRouteParams } from '../searchRoute';
import { useListings } from '../useListings';
import { useShortlist } from '../useShortlist';
import { HomeStrip } from './HomeStrip';
import { Section } from './parts';

const STRIP_SHOWN = 6;
const PAGE_END = 24;

const search = (city = '') => {
  const params = Object.entries(toRouteParams('sale', { ...EMPTY_FILTERS, city }));
  router.dismissTo({
    pathname: '/properties',
    params: Object.fromEntries(
      params.filter((entry): entry is [string, string] => entry[1] !== undefined),
    ),
  });
};

/** A paused home (board ListingPaused) or one that has gone (ListingGone): what happened, then the way on. */
export function UnavailablePage({ stub }: { stub?: UnavailableListing }) {
  const c = useColors();
  const bottomInset = useBottomInset();
  const isPaused = stub?.reason === 'paused';
  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <ScreenHeader
        leading="back"
        title={stub && isPaused ? stub.title : 'Home'}
        subtitle={stub && isPaused ? `${stub.localityPublic}, ${stub.city}` : undefined}
        isPinned
      />
      <ScrollView
        contentContainerStyle={[
          styles.page,
          { paddingBottom: PAGE_END + (isPaused ? 0 : bottomInset) },
        ]}
      >
        {stub && isPaused ? <Paused stub={stub} /> : <Gone stub={stub} />}
        <OtherHomes city={stub?.city ?? ''} />
      </ScrollView>
      {stub && isPaused ? (
        <StickyAction secondary={<RemoveSaved code={stub.listingCode} />}>
          <Button label="See other homes" onPress={() => search(stub.city)} />
        </StickyAction>
      ) : null}
    </View>
  );
}

/** The stub has no photo and no price, so an icon stands where they are drawn. */
function Paused({ stub }: { stub: UnavailableListing }) {
  const c = useColors();
  return (
    <>
      <View style={[styles.card, { backgroundColor: c.page }]}>
        <View style={[styles.picture, { backgroundColor: c.tint }]}>
          <Icon name="home" size={44} color={c.ink} />
          <View style={styles.badge}>
            <Badge label="Paused" tone="wait" />
          </View>
        </View>
        <Text
          style={[textStyles.rowTitle, styles.name, { color: c.ink }]}
        >{`${stub.title} in ${stub.localityPublic}`}</Text>
      </View>
      <Section title="The poster is taking a break" gap={4}>
        <Text style={[textStyles.body, { color: c.muted }]}>
          They have stopped calls and messages for now. It may come back.
        </Text>
        <View style={[styles.lines, { borderColor: c.line }]}>
          <Line icon="heart" words="If you saved it, keep it. It opens again here if it returns." />
          <Line
            icon="phone"
            words="If you opened the number before, it is still in your account."
          />
        </View>
      </Section>
    </>
  );
}

function Line({ icon, words }: { icon: IconName; words: string }) {
  const c = useColors();
  return (
    <View style={styles.line}>
      <Icon name={icon} size={20} color={c.accent} />
      <Text style={[textStyles.body, styles.words, { color: c.ink }]}>{words}</Text>
    </View>
  );
}

function Gone({ stub }: { stub?: UnavailableListing }) {
  const copy = stub
    ? unavailableCopy(stub)
    : {
        title: 'This home is no longer listed',
        message: 'It is not on Buy N Build now. Search has more like it.',
      };
  return (
    <>
      <HousePanel icon="home" title={copy.title} message={copy.message}>
        <Button label="Search homes" onPress={() => search(stub?.city)} />
      </HousePanel>
      <View style={styles.search}>
        <SearchPill
          placeholder="Area, project or landmark"
          onPress={() => router.dismissTo('/discover')}
        />
      </View>
    </>
  );
}

function OtherHomes({ city }: { city: string }) {
  const insets = useSafeAreaInsets();
  // Extra, not the point of the page: while loading, on error or with none, say nothing.
  const homes = useListings('sale', { ...EMPTY_FILTERS, city });
  return (
    <HomeStrip
      title={city ? `For sale in ${city}` : 'For sale now'}
      items={homes.data?.items.slice(0, STRIP_SHOWN) ?? []}
      bleed={{ left: pageEdge + insets.left, right: pageEdge + insets.right }}
      onSeeAll={() => search(city)}
    />
  );
}

/** Only for a home that is among their saved ones: a paused home can be taken off that list, not put on it. */
function RemoveSaved({ code }: { code: string }) {
  const { isSignedIn, query, removeGone } = useShortlist();
  const isSaved =
    isSignedIn && query.data?.noLongerListed?.some((stub) => stub.listingCode === code);
  if (!isSaved) return null;
  return (
    <Button
      label="Saved"
      variant="secondary"
      accessibilityLabel="Remove from saved"
      onPress={() => removeGone(code)}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1, paddingHorizontal: pageEdge, paddingTop: 14 },
  card: { padding: 10, borderRadius: radius.card, borderCurve: 'continuous' },
  picture: {
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  badge: { position: 'absolute', top: 10, left: 10 },
  name: { marginTop: 10, paddingHorizontal: 4 },
  lines: { marginTop: 14, paddingTop: 14, gap: 14, borderTopWidth: 1 },
  line: { flexDirection: 'row', gap: 12 },
  words: { flex: 1 },
  search: { marginTop: 16 },
});
