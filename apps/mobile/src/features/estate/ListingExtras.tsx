import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { listingGroups } from '@buybuild/utils/listing-details';
import { FactRows } from '@/features/ui/FactRows';
import { Icon } from '@/features/ui/Icon';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { AreaPrices } from './AreaPrices';
import { EmiCard } from './calc/EmiCard';
import { CompareEntry } from './compare/CompareEntry';
import { contactPoster, moreRows, ownTitle, pageKind } from './detail/detailModel';
import { HomeStrip } from './detail/HomeStrip';
import { Section } from './detail/parts';
import { IconRow } from './IconRow';
import { listingPlace, mapsUrl } from './listingDisplay';
import { ListingMap } from './ListingMap';
import { youtubeLink } from './listingPage';
import { ListingVideo } from './ListingVideo';
import { ListingVoiceOver } from './ListingVoiceOver';
import { PlanImage } from './PlanImage';
import { useSimilarListings } from './useListings';
import { VideoLink } from './VideoLink';

/** "See all" opens the rest. */
const SIMILAR_SHOWN = 6;

/**
 * The second half of a property's page: plans, video, voice recording, what it costs, the other
 * facts, where it is, then `contact` and homes like it. Each card is left out
 * when the poster gave nothing.
 */
export function ListingExtras({
  listing,
  plans,
  now,
  hasPosterCard,
  isOwn,
  bleed,
  contact,
  onSeeAll,
}: {
  listing: PublicListing;
  plans: readonly string[];
  now: Date;
  /** The card with the poster's name is on the page, so "More details" need not repeat it. */
  hasPosterCard: boolean;
  isOwn: boolean;
  bleed: { left: number; right: number };
  /** Who posted it, or the poster's own controls. */
  contact: ReactNode;
  onSeeAll: () => void;
}) {
  const c = useColors();
  const more = moreRows(listing, now, hasPosterCard);
  const title = ownTitle(listing);
  const price = listingGroups(listing).find((group) => group.id === 'price-details');

  return (
    <>
      <Plans listing={listing} plans={plans} />
      <ListingVideos listing={listing} />
      <ListingVoiceOver key={listing.voiceOver?.id} listing={listing} />
      {price ? (
        <Section title={price.title}>
          <FactRows facts={price.facts} />
        </Section>
      ) : null}
      {isOwn ? null : (
        <>
          <EmiCard listing={listing} />
          <View style={styles.tools}>
            <CompareEntry listing={listing} />
          </View>
        </>
      )}
      {title || more.length > 0 || listing.isVerified ? (
        <Section title="More details">
          <View style={styles.stack}>
            {title ? <Text style={[textStyles.body, { color: c.ink }]}>{title}</Text> : null}
            <FactRows facts={more} />
            {listing.isVerified ? (
              // A badge that does not say what it checked is decoration.
              <Text style={[textStyles.caption, { color: c.muted }]}>
                Ownership checked: our team has seen a document showing who owns this property.
              </Text>
            ) : null}
          </View>
        </Section>
      ) : null}
      <Location listing={listing} />
      <AreaPrices listing={listing} />
      {pageKind(listing) === 'land' && listing.isAvailable && !isOwn ? <BuildHere /> : null}
      {contact}
      {/* A home off the market has them at the top, and the poster needs none. */}
      {isOwn || !listing.isAvailable ? null : (
        <Similar listing={listing} bleed={bleed} onSeeAll={onSeeAll} />
      )}
    </>
  );
}

function Plans({ listing, plans }: { listing: PublicListing; plans: readonly string[] }) {
  const c = useColors();
  const code = listing.listingCode;
  if (plans.length === 0) return null;
  return (
    <Section
      title={plans.length === 1 ? 'Floor plan' : 'Floor plans'}
      link={{
        label: 'See all',
        accessibilityLabel: 'See all floor plans',
        onPress: () =>
          router.push({ pathname: '/properties/[code]/photos', params: { code, plans: '1' } }),
      }}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.plans}
      >
        {plans.map((uri, index) => (
          <Pressable
            key={uri}
            onPress={() =>
              router.push({
                pathname: '/photos/[code]',
                params: { code, index: String(index), plans: '1' },
              })
            }
            accessibilityRole="imagebutton"
            accessibilityLabel={`Floor plan ${index + 1} of ${plans.length}. Opens full screen`}
            style={({ pressed }) => [
              styles.plan,
              { backgroundColor: c.surface },
              pressed && styles.pressed,
            ]}
          >
            <PlanImage uri={uri} style={styles.fill} />
          </Pressable>
        ))}
      </ScrollView>
    </Section>
  );
}

/** The poster's own video and their YouTube link; also at the foot of the photos page. */
export function ListingVideos({ listing }: { listing: PublicListing }) {
  const videoUri = listing.video ? imageUri(listing.video.url, API_BASE_URL) : null;
  const youtube = youtubeLink(listing);
  if (!videoUri && !youtube) return null;
  return (
    <Section title="Video">
      <View style={styles.stack}>
        {videoUri ? <ListingVideo uri={videoUri} title={listing.title} /> : null}
        {youtube ? (
          <VideoLink
            url={youtube}
            photo={imageUri(listing.coverImageUrl, API_BASE_URL)}
            poster={contactPoster(listing)}
          />
        ) : null}
      </View>
    </Section>
  );
}

function Location({ listing }: { listing: PublicListing }) {
  const c = useColors();
  const url = mapsUrl(listing);
  // iPhone draws the map, which has its own link under it.
  const hasMap =
    process.env.EXPO_OS === 'ios' && listing.latitude != null && listing.longitude != null;
  const place = [listingPlace(listing), listing.pincode].filter(Boolean).join(' ');
  return (
    <Section
      title="Where it is"
      link={
        url && !hasMap
          ? {
              label: 'Open map',
              accessibilityLabel: 'Open the map',
              onPress: () => void Linking.openURL(url),
            }
          : undefined
      }
    >
      <View style={styles.stack}>
        <View style={styles.place} accessible>
          <Icon name="pin" size={20} color={c.accent} />
          <Text style={[textStyles.body, styles.words, { color: c.ink }]}>
            {`${place}. This is the area. The ${contactPoster(listing)} shares the exact address when you talk.`}
          </Text>
        </View>
        {hasMap && url && listing.latitude != null && listing.longitude != null ? (
          <ListingMap
            latitude={listing.latitude}
            longitude={listing.longitude}
            title={listing.title}
            mapsUrl={url}
          />
        ) : null}
      </View>
    </Section>
  );
}

/** From a plot to the people who measure it and plan the house. */
function BuildHere() {
  return (
    <Section title="Plan to build here?">
      <IconRow
        icon="ruler"
        title="Get the land measured"
        note="Surveyors"
        onPress={() =>
          router.dismissTo(
            { pathname: '/experts', params: { type: 'surveyors' } },
            { withAnchor: true },
          )
        }
      />
      <IconRow
        icon="floors"
        title="Get a house plan"
        note="Architects"
        onPress={() =>
          router.dismissTo(
            { pathname: '/experts', params: { type: 'architects' } },
            { withAnchor: true },
          )
        }
      />
    </Section>
  );
}

function Similar({
  listing,
  bleed,
  onSeeAll,
}: {
  listing: PublicListing;
  bleed: { left: number; right: number };
  onSeeAll: () => void;
}) {
  const similar = useSimilarListings(listing.listingCode);
  // Extra, not the point of the page: while loading, on error or with none, say nothing.
  return (
    <HomeStrip
      title={SIMILAR[pageKind(listing)]}
      items={similar.data?.items.slice(0, SIMILAR_SHOWN) ?? []}
      bleed={bleed}
      onSeeAll={onSeeAll}
    />
  );
}

const SIMILAR = {
  sale: 'Homes like this',
  rent: 'More homes for rent',
  pg: 'Other PGs',
  land: 'More plots',
  commercial: 'More places like this',
};

const styles = StyleSheet.create({
  stack: { gap: 12 },
  tools: { marginTop: 12 },
  plans: { gap: 8 },
  plan: {
    width: 220,
    height: 160,
    padding: 8,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  fill: { flex: 1 },
  pressed: { opacity: 0.75 },
  place: { flexDirection: 'row', gap: 10 },
  words: { flex: 1 },
});
