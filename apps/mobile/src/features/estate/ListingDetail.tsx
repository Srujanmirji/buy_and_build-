import { useState, type ReactNode } from 'react';
import { router } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PublicListing } from '@buybuild/contracts/types';
import { ContactPanel } from '@/features/reveals/ContactPanel';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { API_BASE_URL } from '@/lib/config';
import { formatMemberSince } from '@/lib/dates';
import { imageUri } from '@/lib/images';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { DetailHero } from './DetailHero';
import {
  dealLabel,
  detailFacts,
  furnishedItems,
  houseRules,
  listingPlace,
  mapsUrl,
  photoBadge,
  postedLine,
  priceParts,
  rentTerms,
  unavailableLabel,
} from './listingDisplay';
import { ListingMap } from './ListingMap';
import { floorPlanUrls, listingPapers } from './listingPage';
import { ListingRowCard } from './ListingRowCard';
import { ListingVideo } from './ListingVideo';
import { PhotoBadge } from './PhotoBadge';
import { useSimilarListings } from './useListings';

/** Lines of "About this home" before Read more. */
const ABOUT_LINES = 4;
const EDGE = 16;

export interface ListingDetailProps {
  listing: PublicListing;
  /** The viewer posted it: they see it as buyers do, without the contact flow. */
  isOwn: boolean;
  now: Date;
}

/**
 * Property details (screen 5), top to bottom as the board: photo, badges,
 * price and contact right under it, facts, about, amenities, house rules,
 * location, who posted it, and similar homes. The tab bar stays, so no
 * action bar is stacked on it.
 *
 * The owner's number is never on this screen: ContactPanel asks for it, and
 * only when the buyer does (project rule).
 */
export function ListingDetail({ listing, isOwn, now }: ListingDetailProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { amount, per } = priceParts(listing);
  const badge = photoBadge(listing);
  const terms = rentTerms(listing);
  const facts = detailFacts(listing);
  const rules = houseRules(listing);
  const items = listing.furnishing !== 'unfurnished' ? furnishedItems(listing) : [];
  const amenities = [...(listing.amenities ?? []), ...items];
  const mapLink = mapsUrl(listing);
  const papers = listingPapers(listing);
  const plans = floorPlanUrls(listing, API_BASE_URL);
  const videoUri = listing.video ? imageUri(listing.video.url, API_BASE_URL) : null;

  return (
    <View style={styles.page}>
      <DetailHero listing={listing} />

      <View style={[styles.body, { paddingLeft: EDGE + insets.left, paddingRight: EDGE + insets.right }]}>
        <View style={styles.summary}>
          <View style={styles.badges}>
            {badge ? <PhotoBadge label={badge} isInline /> : null}
            <View style={[styles.pill, { backgroundColor: c.surfaceDim }]}>
              <Text style={[textStyles.caption, { color: c.ink }]}>{dealLabel(listing)}</Text>
            </View>
          </View>

          {!listing.isAvailable ? (
            <Text style={[textStyles.headline, styles.gone, { color: c.ink, backgroundColor: c.surfaceDim }]}>
              {unavailableLabel(listing)}. The owner marked it no longer available.
            </Text>
          ) : null}

          <Text style={[textStyles.largeTitle, { color: c.ink }]} accessibilityRole="header">
            {amount}
            {per ? <Text style={[textStyles.body, { color: c.muted }]}>{per}</Text> : null}
          </Text>
          {terms ? <Text style={[textStyles.subheadline, { color: c.muted }]}>{terms}</Text> : null}
          <Text style={[textStyles.headline, { color: c.ink }]}>{listing.title}</Text>
          {listing.isVerified ? (
            // A badge that does not say what it checked is decoration.
            <Text style={[textStyles.footnote, { color: c.ink }]}>
              Ownership verified: our team has seen a document showing who owns this property.
            </Text>
          ) : null}
          <Text style={[textStyles.footnote, { color: c.muted }]}>{postedLine(listing, now)}</Text>

          {isOwn ? (
            <Text style={[textStyles.subheadline, { color: c.muted }]}>
              This is your listing, as buyers see it. They reveal your number from here.
            </Text>
          ) : (
            <ContactPanel subjectType="listing" subjectCode={listing.listingCode} who="the owner" name={listing.sellerName} />
          )}
        </View>

        {facts.length > 0 ? (
          <View style={styles.facts}>
            {facts.map((fact) => (
              <View key={fact.label} style={[styles.fact, { backgroundColor: c.surfaceDim }]} accessible>
                <Text style={[textStyles.caption, { color: c.muted }]}>{fact.label}</Text>
                <Text style={[textStyles.headline, { color: c.ink }]}>{fact.value}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {listing.description ? <About text={listing.description} /> : null}

        {papers.length > 0 ? (
          <Section title="Visits and papers">
            <View style={styles.facts}>
              {papers.map((paper) => (
                <View key={paper.label} style={[styles.paper, { backgroundColor: c.surfaceDim }]} accessible>
                  <Text style={[textStyles.caption, { color: c.muted }]}>{paper.label}</Text>
                  <Text style={[textStyles.headline, { color: c.ink }]}>{paper.value}</Text>
                </View>
              ))}
            </View>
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
                  style={[styles.plan, { backgroundColor: c.surfaceDim }]}
                >
                  <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="contain" />
                </Pressable>
              ))}
            </ScrollView>
          </Section>
        ) : null}

        {amenities.length > 0 ? (
          <Section title="Amenities">
            <View style={styles.amenities}>
              {amenities.map((amenity) => (
                <View key={amenity} style={[styles.amenity, { borderColor: c.border }]}>
                  <Text style={[textStyles.subheadline, { color: c.ink }]}>{amenity}</Text>
                </View>
              ))}
            </View>
          </Section>
        ) : null}

        {rules ? (
          <Section title="House rules">
            <Text style={[textStyles.body, { color: c.ink }]}>{rules}</Text>
          </Section>
        ) : null}

        {videoUri ? <ListingVideo uri={videoUri} title={listing.title} /> : null}

        <Section title="Location">
          {mapLink && listing.latitude != null && listing.longitude != null ? (
            <ListingMap latitude={listing.latitude} longitude={listing.longitude} title={listing.title} mapsUrl={mapLink} />
          ) : null}
          <Text style={[textStyles.headline, { color: c.ink }]}>{listingPlace(listing)}</Text>
          <Text style={[textStyles.footnote, { color: c.muted }]}>
            Approximate area. The owner shares the exact address once you&apos;re in touch.
          </Text>
        </Section>

        {listing.sellerName ? <Poster listing={listing} /> : null}
        {isOwn ? null : <ReportOrBlock subject={{ kind: 'listing', code: listing.listingCode }} />}

        <Similar listingCode={listing.listingCode} />
      </View>
    </View>
  );
}

function About({ text }: { text: string }) {
  const c = useColors();
  const [isOpen, setOpen] = useState(false);
  const [isLong, setLong] = useState(false);
  return (
    <Section title="About this home">
      <Text
        style={[textStyles.body, { color: c.ink }]}
        numberOfLines={isOpen ? undefined : ABOUT_LINES}
        onTextLayout={(event) => !isOpen && setLong(event.nativeEvent.lines.length >= ABOUT_LINES)}
      >
        {text}
      </Text>
      {isLong ? (
        <Pressable onPress={() => setOpen((open) => !open)} accessibilityRole="button" style={styles.more}>
          <Text style={[textStyles.headline, { color: c.actionText }]}>{isOpen ? 'Read less' : 'Read more'}</Text>
        </Pressable>
      ) : null}
    </Section>
  );
}

function Poster({ listing }: { listing: PublicListing }) {
  const c = useColors();
  const name = listing.sellerName ?? '';
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join('');
  const role = listing.listedBy === 'agent' ? 'Agent' : listing.listedBy === 'builder' ? 'Builder' : 'Owner';
  const since = formatMemberSince(listing.sellerSince);
  return (
    <View style={[styles.poster, { borderColor: c.border }]} accessible>
      <View style={[styles.avatar, { backgroundColor: c.ink }]} accessibilityElementsHidden>
        <Text style={[textStyles.headline, { color: c.page }]}>{initials}</Text>
      </View>
      <View style={styles.posterWords}>
        <Text style={[textStyles.headline, { color: c.ink }]}>{name}</Text>
        <Text style={[textStyles.footnote, { color: c.muted }]}>
          {[role, since?.replace('Member since', 'on Buy N Build since')].filter(Boolean).join(' · ')}
        </Text>
      </View>
    </View>
  );
}

function Similar({ listingCode }: { listingCode: string }) {
  const similar = useSimilarListings(listingCode);
  const items = similar.data?.items ?? [];
  // Extra, not the point of the page: while loading, on error or with none, say nothing.
  if (items.length === 0) return null;
  return (
    <Section title="Similar homes nearby">
      <View style={styles.similar}>
        {items.map((item) => (
          <ListingRowCard key={item.listingCode} listing={item} />
        ))}
      </View>
    </Section>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={styles.section}>
      <Text style={[textStyles.section, { color: c.ink }]} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: 0 },
  body: { paddingTop: 18, gap: 24 },
  summary: { gap: 6 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill },
  gone: { padding: 10, borderRadius: radius.control, overflow: 'hidden' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fact: { flexGrow: 1, flexBasis: '30%', gap: 2, padding: 12, borderRadius: radius.control },
  section: { gap: 10 },
  paper: { flexBasis: '100%', gap: 2, padding: 12, borderRadius: radius.control },
  plans: { gap: 8 },
  plan: { width: 220, height: 160, borderRadius: radius.control, overflow: 'hidden' },
  amenities: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  amenity: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1 },
  more: { minHeight: minTouch, justifyContent: 'center', alignSelf: 'flex-start' },
  poster: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderWidth: 1, borderRadius: radius.card },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  posterWords: { flex: 1, gap: 2 },
  similar: { gap: 14 },
});
