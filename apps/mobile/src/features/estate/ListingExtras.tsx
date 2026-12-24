import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { FactRows } from '@/features/ui/FactRows';
import { MediaRow } from '@/features/ui/MediaRow';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { cardDetail, cardPrice, cardTitle } from './listingCard';
import { furnishedItems, houseRules, listingPlace, mapsUrl } from './listingDisplay';
import { ListingMap } from './ListingMap';
import { floorPlanUrls, listingPapers, moreFacts } from './listingPage';
import { ListingVideo } from './ListingVideo';
import { SaveHeart } from './SaveHeart';
import { useSimilarListings } from './useListings';

/**
 * What the property page also says, between the design's own facts and "Report
 * this listing": the design does not draw these, so they use its parts and
 * stay below what it does draw. Each is left out when the poster gave nothing.
 */
export function ListingExtras({ listing, now }: { listing: PublicListing; now: Date }) {
  const c = useColors();
  const items = listing.furnishing !== 'unfurnished' ? furnishedItems(listing) : [];
  const amenities = [...(listing.amenities ?? []), ...items];
  const rules = houseRules(listing);
  const papers = listingPapers(listing);
  const plans = floorPlanUrls(listing, API_BASE_URL);
  const videoUri = listing.video ? imageUri(listing.video.url, API_BASE_URL) : null;
  const mapLink = mapsUrl(listing);

  return (
    <>
      <Section title="More details">
        <Text style={[textStyles.body, { color: c.inkSoft }]}>{listing.title}</Text>
        <FactRows facts={moreFacts(listing, now)} />
        {listing.isVerified ? (
          // A badge that does not say what it checked is decoration.
          <Text style={[textStyles.caption, { color: c.muted }]}>
            Ownership checked: our team has seen a document showing who owns this property.
          </Text>
        ) : null}
      </Section>

      {amenities.length > 0 ? (
        <Section title="Amenities">
          <View style={styles.names}>
            {amenities.map((amenity) => (
              <Text key={amenity} style={[textStyles.headingLight, { color: c.ink }]}>
                {amenity}
              </Text>
            ))}
          </View>
        </Section>
      ) : null}

      {rules ? (
        <Section title="House rules">
          <Text style={[textStyles.body, { color: c.inkSoft }]}>{rules}</Text>
        </Section>
      ) : null}

      {papers.length > 0 ? (
        <Section title="Visits and papers">
          <FactRows facts={papers} />
        </Section>
      ) : null}

      {plans.length > 0 ? (
        <Section title="Floor plans">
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

      {videoUri ? (
        <Section title="Video">
          <ListingVideo uri={videoUri} title={listing.title} />
        </Section>
      ) : null}

      <Section title="Location">
        <View style={styles.place}>
          <Text style={[textStyles.headingLight, { color: c.ink }]}>{listingPlace(listing)}</Text>
          <Text style={[textStyles.caption, { color: c.muted }]}>
            Approximate area. The owner shares the exact address once you&apos;re in touch.
          </Text>
        </View>
        {mapLink && listing.latitude != null && listing.longitude != null ? (
          <ListingMap latitude={listing.latitude} longitude={listing.longitude} title={listing.title} mapsUrl={mapLink} />
        ) : null}
      </Section>

      <Similar listingCode={listing.listingCode} now={now} />
    </>
  );
}

function Similar({ listingCode, now }: { listingCode: string; now: Date }) {
  const similar = useSimilarListings(listingCode);
  const items = similar.data?.items ?? [];
  // Extra, not the point of the page: while loading, on error or with none, say nothing.
  if (items.length === 0) return null;
  return (
    <Section title="Similar homes nearby">
      <View style={styles.similar}>
        {items.map((item) => {
          const { amount, unit } = cardPrice(item);
          return (
            <MediaRow
              key={item.listingCode}
              photo={imageUri(item.coverImageUrl, API_BASE_URL)}
              fallbackIcon="home"
              title={unit ? `${amount} ${unit}` : amount}
              line={cardTitle(item)}
              detail={cardDetail(item, 'possession', now)}
              onPress={() => router.push(`/properties/${item.listingCode}`)}
              right={<SaveHeart listing={item} isOnPhoto={false} />}
            />
          );
        })}
      </View>
    </Section>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <SectionTitle title={title} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 52, gap: 16 },
  names: { gap: 10 },
  place: { gap: 4 },
  plans: { gap: 4 },
  plan: { width: 220, height: 160, borderRadius: radius.control, overflow: 'hidden' },
  pressed: { opacity: 0.75 },
  similar: { gap: 24 },
});
