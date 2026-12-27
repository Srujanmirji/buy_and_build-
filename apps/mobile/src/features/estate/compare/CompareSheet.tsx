import { useState } from 'react';
import { router, usePathname } from 'expo-router';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { listedAreaSqft } from '@buybuild/utils/formatters';
import { formatArea } from '@/lib/area';
import { Grid } from '@/features/estate/detail/parts';
import { homeName } from '@/features/estate/listingCard';
import { priceParts, unavailableLabel } from '@/features/estate/listingDisplay';
import { isCramped } from '@/features/estate/savedCards';
import { useShortlist } from '@/features/estate/useShortlist';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { PhotoCard } from '@/features/ui/PhotoCard';
import { Sheet } from '@/features/ui/Sheet';
import { TextLink } from '@/features/ui/TextLink';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { radius, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { CompareNotices } from './CompareNotices';
import { compareNoun, MAX_COMPARE, otherPicks, togglePick } from './compareModel';
import { useComparedListings, useComparePicks } from './useCompare';

interface CompareSheetProps {
  isVisible: boolean;
  title: string;
  onClose: () => void;
  /** The property page it was opened from; left out on the compare page itself. */
  current?: PublicListing;
  onCompare: () => void;
}

/** Choosing what to compare: this home, the saved ones, and any picked from elsewhere. */
export function CompareSheet({ isVisible, title, onClose, current, onCompare }: CompareSheetProps) {
  const noun = compareNoun(title);
  const [isRefused, setRefused] = useState(false);
  if (!isVisible && isRefused) setRefused(false);
  return (
    <Sheet
      isVisible={isVisible}
      title={title}
      onClose={onClose}
      footer={<Foot noun={noun} isRefused={isRefused} onClose={onClose} onCompare={onCompare} />}
    >
      <PickList noun={noun} onRefused={setRefused} current={current} onClose={onClose} />
    </Sheet>
  );
}

function Foot({
  noun,
  isRefused,
  onClose,
  onCompare,
}: Pick<CompareSheetProps, 'onClose' | 'onCompare'> & { noun: string; isRefused: boolean }) {
  const c = useColors();
  const { picks } = useComparePicks();
  // Here, beside the count, so it is seen however far the list is scrolled.
  const refusal =
    isRefused && picks.length >= MAX_COMPARE
      ? `You can compare ${MAX_COMPARE}. Unpick one first.`
      : '';
  useAnnounce(refusal);
  const findAnother = () => {
    onClose();
    router.dismissTo('/properties');
  };
  return (
    <View style={styles.foot}>
      {refusal ? (
        <Text style={[textStyles.note, { color: c.danger }]} accessibilityLiveRegion="polite">
          {refusal}
        </Text>
      ) : null}
      <View style={styles.count}>
        <Text style={[textStyles.label, { color: c.ink }]} accessibilityLiveRegion="polite">
          {`${picks.length} of ${MAX_COMPARE} picked`}
        </Text>
        <TextLink label={`Find another ${noun}`} variant="strong" onPress={findAnother} isAtEnd />
      </View>
      <Button
        label={picks.length < 2 ? 'Pick at least 2' : `Compare ${picks.length} ${noun}s`}
        onPress={onCompare}
        disabled={picks.length < 2}
      />
    </View>
  );
}

function PickList({
  noun,
  onRefused,
  current,
  onClose,
}: Pick<CompareSheetProps, 'current' | 'onClose'> & {
  noun: string;
  onRefused: (isRefused: boolean) => void;
}) {
  const c = useColors();
  const path = usePathname();
  const { picks, setPicks } = useComparePicks();
  const { isSignedIn, query } = useShortlist();
  // What was picked as the sheet opened: unticking one of these must not take its card away.
  const [held] = useState(picks);
  const { width, fontScale } = useWindowDimensions();
  const columns = isCramped(width, fontScale) ? 1 : 2;
  const saved = (query.data?.items ?? []).filter(
    (item) => item.isAvailable && item.listingCode !== current?.listingCode,
  );
  const shown = [current?.listingCode, ...saved.map((item) => item.listingCode)];
  const others = useComparedListings(otherPicks(held, picks, shown));

  const card = (listing: PublicListing, isThis = false) => (
    <PickCard
      listing={listing}
      noun={noun}
      isThis={isThis}
      isPicked={picks.includes(listing.listingCode)}
      onPress={() => {
        onRefused(!picks.includes(listing.listingCode) && picks.length >= MAX_COMPARE);
        setPicks(togglePick(picks, listing.listingCode));
      }}
    />
  );
  const grid = (items: readonly PublicListing[]) => (
    <Grid items={items} columns={columns} gap={12} render={(item) => card(item)} />
  );
  const signIn = () => {
    onClose();
    router.push(`/auth?next=${encodeURIComponent(path)}`);
  };

  return (
    <>
      <Text
        style={[textStyles.body, { color: c.ink }]}
      >{`Pick up to ${MAX_COMPARE} and see them side by side.`}</Text>
      {current ? card(current, true) : null}
      {others.listings.length > 0 ? (
        <>
          <Title>Also picked</Title>
          {grid(others.listings)}
        </>
      ) : null}
      <CompareNotices
        gone={others.gone.filter((code) => picks.includes(code))}
        onRemove={(codes) => setPicks(picks.filter((code) => !codes.includes(code)))}
        failed={others.failed.filter((code) => picks.includes(code))}
        onRetry={others.retry}
      />
      {!isSignedIn ? (
        <TextLink label={`Sign in to pick from your saved ${noun}s`} onPress={signIn} />
      ) : (
        <>
          <Title>{`From your saved ${noun}s`}</Title>
          {query.data ? (
            saved.length > 0 ? (
              // ponytail: every saved home at once, as the server sends them; a paged list when people save hundreds.
              grid(saved)
            ) : (
              <Text style={[textStyles.bodySmall, { color: c.muted }]}>
                {`No other saved ${noun}s yet.`}
              </Text>
            )
          ) : query.isError ? (
            <View>
              <Text style={[textStyles.bodySmall, { color: c.ink }]} accessibilityRole="alert">
                {`Couldn’t load your saved ${noun}s.`}
              </Text>
              <TextLink label="Try again" onPress={() => void query.refetch()} />
            </View>
          ) : (
            <LoadingSkeleton label={`Loading your saved ${noun}s`} variant="row" count={2} />
          )}
        </>
      )}
    </>
  );
}

function Title({ children }: { children: string }) {
  const c = useColors();
  return (
    <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
      {children}
    </Text>
  );
}

/** A photo that is a tick box: a dark edge and a tick when picked, and announced as ticked or not. */
function PickCard({
  listing,
  noun,
  isThis,
  isPicked,
  onPress,
}: {
  listing: PublicListing;
  noun: string;
  isThis: boolean;
  isPicked: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  const { amount, per } = priceParts(listing);
  const area = listedAreaSqft(listing) ?? listing.plotAreaSqft;
  const size = area ? formatArea(area) : null;
  const place = listing.localityPublic.trim() || listing.city;
  const name = homeName(listing);
  const off = listing.isAvailable ? null : unavailableLabel(listing);
  return (
    <View style={[styles.pick, { borderColor: isPicked ? c.accent : 'transparent' }]}>
      <PhotoCard
        size={isThis ? 'large' : 'small'}
        height={200}
        photo={imageUri(listing.coverImageUrl, API_BASE_URL)}
        price={amount}
        priceUnit={per ?? undefined}
        title={name}
        place={[place, size].filter(Boolean).join('\n')}
        status={off ?? (isThis ? `This ${noun}` : undefined)}
        isChecked={isPicked}
        accessibilityLabel={[
          isThis ? `this ${noun}` : null,
          off,
          amount,
          per ? 'a month' : null,
          name,
          place,
          size,
        ]
          .filter(Boolean)
          .join(', ')}
        onPress={onPress}
        corner={
          isPicked ? (
            // Drawn only: the card already says it is picked. A tap on it does what the card does.
            <Pressable
              onPress={onPress}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[styles.tick, { backgroundColor: c.ink }]}
            >
              <Icon name="check" size={20} color={c.onInk} />
            </Pressable>
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  foot: { gap: 10 },
  count: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
  },
  // Outside the card's own corners, so the edge follows them.
  pick: {
    flex: 1,
    padding: 2,
    borderWidth: 2,
    borderRadius: radius.card + 4,
    borderCurve: 'continuous',
  },
  tick: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
