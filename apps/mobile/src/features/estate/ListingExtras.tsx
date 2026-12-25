import { router } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { listingGroups } from '@buybuild/utils/listing-details';
import { FactRows } from '@/features/ui/FactRows';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { PhotoCard } from '@/features/ui/PhotoCard';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { AreaPrices } from './AreaPrices';
import { EmiCard } from './calc/EmiCard';
import { CompareEntry } from './compare/CompareEntry';
import { contactPoster, moreRows, ownTitle, pageKind } from './detail/detailModel';
import { Grid, Section } from './detail/parts';
import { homeName } from './listingCard';
import { listingPlace, mapsUrl, priceParts } from './listingDisplay';
import { ListingMap } from './ListingMap';
import { floorPlanUrls, homeStats, youtubeLink } from './listingPage';
import { ListingVideo } from './ListingVideo';
import { SaveHeart } from './SaveHeart';
import { useSimilarListings } from './useListings';
import { VideoLink } from './VideoLink';

/** As drawn: one row. "See all" opens the rest. */
const SIMILAR_SHOWN = 2;

/**
 * The end of a property's page. What the design does not draw (the other facts,
 * the price breakdown, floor plans, video) stands above its Location and
 * similar homes; each block is left out when the poster gave nothing.
 */
export function ListingExtras({
  listing,
  now,
  hasOwnerCard,
  isSignedOut,
  onSeeAll,
}: {
  listing: PublicListing;
  now: Date;
  /** The named card is on screen above, so "More details" need not repeat it. */
  hasOwnerCard: boolean;
  /** Signed out, the page is drawn with smaller similar homes. */
  isSignedOut: boolean;
  onSeeAll: () => void;
}) {
  const c = useColors();
  const more = moreRows(listing, now, hasOwnerCard);
  const title = ownTitle(listing);
  const price = listingGroups(listing).find((group) => group.id === 'price-details');
  const plans = floorPlanUrls(listing, API_BASE_URL);
  const videoUri = listing.video ? imageUri(listing.video.url, API_BASE_URL) : null;
  const youtube = youtubeLink(listing);

  return (
    <>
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

      {price ? (
        <Section title={price.title}>
          <FactRows facts={price.facts} />
        </Section>
      ) : null}
      <View style={[styles.stack, price ? styles.underFacts : styles.alone]}>
        <EmiCard listing={listing} />
        <CompareEntry listing={listing} />
      </View>

      {plans.length > 0 ? (
        <Section
          title="Floor plans"
          link={{
            label: 'See all',
            accessibilityLabel: 'See all floor plans',
            onPress: () => router.push({ pathname: '/properties/[code]/photos', params: { code: listing.listingCode, plans: '1' } }),
          }}
        >
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.plans}>
            {plans.map((uri, index) => (
              <Pressable
                key={uri}
                onPress={() =>
                  router.push({ pathname: '/photos/[code]', params: { code: listing.listingCode, index: String(index), plans: '1' } })
                }
                accessibilityRole="imagebutton"
                accessibilityLabel={`Floor plan ${index + 1} of ${plans.length}. Opens full screen`}
                style={({ pressed }) => [styles.plan, { backgroundColor: c.surface }, pressed && styles.pressed]}
              >
                {/* Whole, never cropped: a plan with its edges cut off is no use. */}
                <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="contain" />
              </Pressable>
            ))}
          </ScrollView>
        </Section>
      ) : null}

      {videoUri || youtube ? (
        <Section title="Video">
          <View style={styles.stack}>
            {videoUri ? <ListingVideo uri={videoUri} title={listing.title} /> : null}
            {youtube ? (
              <VideoLink url={youtube} photo={imageUri(listing.coverImageUrl, API_BASE_URL)} poster={contactPoster(listing)} />
            ) : null}
          </View>
        </Section>
      ) : null}

      <Location listing={listing} />
      <AreaPrices listing={listing} />
      <Similar listing={listing} isCompact={isSignedOut} onSeeAll={onSeeAll} />
    </>
  );
}

function Location({ listing }: { listing: PublicListing }) {
  const c = useColors();
  const mapLink = mapsUrl(listing);
  return (
    <Section title="Location">
      <View style={styles.stack}>
        <View style={[styles.place, { backgroundColor: c.page, borderColor: c.line }]} accessible>
          <View style={[styles.pin, { backgroundColor: c.properties }]}>
            <Icon name="pin" size={24} color={c.ink} />
          </View>
          <View style={styles.words}>
            <Text style={[textStyles.label, { color: c.ink }]}>{listingPlace(listing)}</Text>
            <Text style={[textStyles.note, styles.under, { color: c.muted }]}>
              {`Approximate area. The ${contactPoster(listing)} shares the exact address once you are in touch.`}
            </Text>
          </View>
        </View>
        {mapLink && listing.latitude != null && listing.longitude != null ? (
          <ListingMap latitude={listing.latitude} longitude={listing.longitude} title={listing.title} mapsUrl={mapLink} />
        ) : null}
      </View>
    </Section>
  );
}

function Similar({ listing, isCompact, onSeeAll }: { listing: PublicListing; isCompact: boolean; onSeeAll: () => void }) {
  const similar = useSimilarListings(listing.listingCode);
  const items = similar.data?.items.slice(0, SIMILAR_SHOWN) ?? [];
  // Extra, not the point of the page: while loading, on error or with none, say nothing.
  if (items.length === 0) return null;
  return (
    <Section
      title={similarTitle(listing)}
      link={{ label: 'See all', accessibilityLabel: 'See all similar ones', onPress: onSeeAll }}
    >
      <Grid items={items} columns={2} gap={12} render={(item) => (isCompact ? <CompactCard item={item} /> : <SimilarCard item={item} />)} />
    </Section>
  );
}

function similarTitle(listing: PublicListing): string {
  const kind = pageKind(listing);
  if (kind === 'land' || kind === 'commercial') return 'Similar listings';
  return kind === 'rent' ? 'Similar homes nearby' : 'Similar homes';
}

function SimilarCard({ item }: { item: PublicListing }) {
  const { amount, per } = priceParts(item);
  const area = homeStats({ ...item, bedrooms: null, bathrooms: null })[0];
  const locality = item.localityPublic.trim() || item.city;
  return (
    <PhotoCard
      size="small"
      photo={imageUri(item.coverImageUrl, API_BASE_URL)}
      price={amount}
      priceUnit={per ?? undefined}
      title={homeName(item)}
      place={area ? `${locality}\n${area.value} sq ft` : locality}
      onPress={() => router.push(`/properties/${item.listingCode}`)}
      corner={<SaveHeart listing={item} />}
    />
  );
}

/** Board OwnerSignIn: a shorter photo, with the price and one line on a plate no wider than its words. */
function CompactCard({ item }: { item: PublicListing }) {
  const c = useColors();
  const { amount, per } = priceParts(item);
  const price = per ? `${amount} ${per}` : amount;
  const name = [homeName(item), item.localityPublic.trim() || item.city].join(', ');
  return (
    <View style={styles.compact}>
      <Pressable
        onPress={() => router.push(`/properties/${item.listingCode}`)}
        accessibilityRole="button"
        accessibilityLabel={`${price}, ${name}`}
        // The plate is in the flow, so large text makes the card taller instead of covering it.
        style={({ pressed }) => [styles.compactPress, pressed && styles.pressed]}
      >
        <Photo source={imageUri(item.coverImageUrl, API_BASE_URL)} emptyLabel="No photo yet" emptyTop={34} emptyColor={c.propertiesPale} iconSize={28} />
        <View style={[styles.compactPlate, { backgroundColor: c.overPhoto }]}>
          <Text style={[textStyles.labelSmall, { color: c.ink }]}>{price}</Text>
          <Text style={[textStyles.caption, { color: c.muted }]}>{name}</Text>
        </View>
      </Pressable>
      <View style={styles.heart}>
        <SaveHeart listing={item} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  compact: { flex: 1, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  // 64 at the top keeps the words clear of the heart.
  compactPress: { flexGrow: 1, minHeight: 196 * scale, justifyContent: 'flex-end', padding: 8, paddingTop: 64 },
  compactPlate: { alignSelf: 'flex-start', maxWidth: '100%', paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.segment, borderCurve: 'continuous' },
  heart: { position: 'absolute', top: 8, right: 8 },
  stack: { gap: 12 },
  underFacts: { marginTop: 12 },
  alone: { marginTop: 36 },
  plans: { gap: 8 },
  plan: { width: 220, height: 160, borderRadius: radius.control, overflow: 'hidden' },
  pressed: { opacity: 0.75 },
  place: { flexDirection: 'row', gap: 14, padding: 16, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  pin: { width: 48, height: 48, borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1 },
  under: { marginTop: 2 },
});
