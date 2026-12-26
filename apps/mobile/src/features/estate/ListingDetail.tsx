import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { router } from 'expo-router';
import { AccessibilityInfo, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PublicListing } from '@buybuild/contracts/types';
import { officeSpace, pgCharges, pgRoomCards } from '@buybuild/utils/listing-highlights';
import { formatPhone, revealErrorMessage } from '@/features/reveals/contactState';
import { useEnquiry } from '@/features/reveals/EnquirySheet';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { RevealSteps } from '@/features/reveals/RevealSteps';
import { useContact } from '@/features/reveals/useContact';
import { Button } from '@/features/ui/Button';
import { FactRows } from '@/features/ui/FactRows';
import { PhotoMosaic } from '@/features/ui/PhotoMosaic';
import { PHOTO_LAP } from '@/features/ui/PhotoTop';
import { Sheet } from '@/features/ui/Sheet';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { TextLink } from '@/features/ui/TextLink';
import { ApiError } from '@/lib/api';
import { API_BASE_URL } from '@/lib/config';
import { displayMaxScale, fonts, pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { ContactCard } from './detail/ContactCard';
import {
  aboutRows,
  aboutTitle,
  amenityNames,
  contactPoster,
  headline,
  landRows,
  lockedCard,
  pageKind,
  pageTitle,
  postedByLine,
  priceNote,
  ruleRows,
  ruleTiles,
  similarFilters,
  visitsSection,
} from './detail/detailModel';
import { canMessage } from './detail/messageRules';
import { MessageOwnerSheet } from './detail/MessageOwner';
import { HeadlineTiles } from './detail/HeadlineTiles';
import { Chips, IconTiles, NotedFacts, Section } from './detail/parts';
import { PgRooms, RentIncludes } from './detail/PgSections';
import { LandSection, SpaceSection } from './detail/SpaceAndLand';
import { DetailHero, goBack } from './DetailHero';
import { priceParts, listingPhotos, type LabelledPhoto } from './listingDisplay';
import { ListingExtras } from './ListingExtras';
import { listingStanding, stickyAction } from './stickyAction';
import { toRouteParams } from './searchRoute';

/** Lines of "About this home" before Read more. */
const ABOUT_LINES = 4;

export interface ListingDetailProps {
  listing: PublicListing;
  /** The viewer posted it: they see it as buyers do, without the contact flow. */
  isOwn: boolean;
  now: Date;
}

/**
 * A property's page: its photo, price and figures, the card to talk to the
 * owner, then what its kind of property has to say. The one main action stays
 * at the foot.
 *
 * The number is never in the listing: `useContact` asks for it, and only when
 * the buyer does (project rule). Give this a `key` of the listing's code.
 */
export function ListingDetail({ listing, isOwn, now }: ListingDetailProps) {
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollView>(null);
  const content = useRef<View>(null);
  const card = useRef<View>(null);
  const { isScrolled, scrolling } = useScrolled();
  const contact = useContact('listing', listing.listingCode);
  const { state, revealed, close } = contact;
  const enquiry = useEnquiry('listing', listing.listingCode);

  const shownPhone = revealed?.phone;
  // The server's name for a listing is its title; this is the person who posted it.
  const poster = contactPoster(listing);
  const ownerName = listing.sellerName ?? `the ${poster}`;
  const shownName = revealed && ownerName;

  const photos = listingPhotos(listing, API_BASE_URL);
  const choice = stickyAction({
    standing: listingStanding(listing),
    isOwn,
    isRevealed: revealed !== undefined,
    contact: state,
    errorCode: contact.error instanceof ApiError ? contact.error.code : undefined,
  });
  // Signed out, refused or with none left, another card stands where the named one would.
  const hasOwnerCard = choice.kind === 'reveal' && lockedCard(listing, isOwn) !== null;

  // The answer lands in the card, but the tap may have come from far down the page.
  const refusal =
    choice.kind === 'similar' && contact.error ? revealErrorMessage(contact.error) : undefined;
  const answer = shownPhone ? `${shownName}, phone number ${formatPhone(shownPhone)}` : refusal;
  useEffect(() => {
    if (!answer) return;
    close();
    // Measured now: the photo above gets shorter with the answer.
    if (content.current) {
      card.current?.measureLayout(content.current, (_left, top) =>
        scroll.current?.scrollTo({ y: Math.max(0, top - insets.top), animated: false }),
      );
    }
    AccessibilityInfo.announceForAccessibility(answer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per answer; `close` is new each render
  }, [answer]);

  const searchHomes = () => router.dismissTo('/properties');
  const searchSimilar = () => {
    const params = Object.entries(toRouteParams(listing.purpose, similarFilters(listing)));
    const given = Object.fromEntries(
      params.filter((entry): entry is [string, string] => entry[1] !== undefined),
    );
    router.dismissTo({ pathname: '/properties', params: given });
  };
  // Off the market and not theirs to call, or signed out: the card holds the way on, so nothing is pinned.
  const isSignedOut = choice.kind === 'sign_in';
  const hasFooter = choice.kind !== 'none' && choice.kind !== 'search' && !isSignedOut;
  const sides = { left: pageEdge + insets.left, right: pageEdge + insets.right };
  const padded = { paddingLeft: sides.left, paddingRight: sides.right };

  const isMessageable = canMessage(listing.isAvailable, choice.kind);
  const contactCard = (
    <>
      <ContactCard
        listing={listing}
        choice={choice}
        contact={contact}
        isOwn={isOwn}
        onSearch={searchHomes}
        onCall={call}
      />
      {isMessageable ? (
        <View style={styles.message}>
          <Button label="Send a message" variant="secondary" onPress={enquiry.open} />
        </View>
      ) : null}
    </>
  );

  return (
    <View style={styles.screen}>
      <ScrollView
        ref={scroll}
        // React Native's own type for this leaves out the null every ref starts with.
        innerViewRef={content as RefObject<View>}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: hasFooter ? 12 : Math.max(32, insets.bottom + 16) }}
        {...scrolling}
      >
        <DetailHero
          listing={listing}
          photos={photos.map((photo) => photo.uri)}
          contact={choice.kind}
        />
        <Intro
          listing={listing}
          now={now}
          style={padded}
          signIn={isSignedOut ? contactCard : null}
        />
        {isSignedOut ? null : (
          <View ref={card} style={[styles.card, padded]}>
            {contactCard}
          </View>
        )}
        <View style={padded}>
          <Body listing={listing} photos={photos} bleed={sides} />
          <ListingExtras
            listing={listing}
            now={now}
            hasOwnerCard={hasOwnerCard}
            isSignedOut={isSignedOut}
            onSeeAll={searchSimilar}
          />
          {isOwn ? null : (
            <View style={styles.report}>
              <ReportOrBlock
                subject={{ kind: 'listing', code: listing.listingCode }}
                onBlocked={goBack}
              />
            </View>
          )}
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
      {isOwn ? null : (
        <MessageOwnerSheet
          enquiry={enquiry}
          listing={listing}
          photo={photos[0]?.uri ?? null}
          onSimilar={searchSimilar}
        />
      )}

      {hasFooter ? (
        <StickyAction
          price={priceParts(listing).amount}
          note={priceNote(listing, revealed !== undefined)}
        >
          <Button
            label={choice.kind === 'call' ? `Call ${ownerName}` : choice.label}
            icon={
              choice.kind === 'reveal' || choice.kind === 'try'
                ? 'lock'
                : choice.kind === 'call'
                  ? 'phone'
                  : undefined
            }
            isLoading={choice.kind === 'reveal' && (choice.isBusy || contact.isRevealing)}
            onPress={
              revealed
                ? () => call(revealed.phone)
                : choice.kind === 'similar'
                  ? searchSimilar
                  : contact.open
            }
          />
        </StickyAction>
      ) : null}
      {isOwn ? null : (
        <Sheet
          isVisible={contact.isOpen && (choice.kind === 'reveal' || choice.kind === 'try')}
          title={`Contact ${ownerName}`}
          onClose={close}
        >
          {/* A refusal is said by the page, as this sheet leaves. */}
          <RevealSteps
            contact={refusal ? { ...contact, error: null } : contact}
            who={`the ${poster}`}
          />
        </Sheet>
      )}
    </View>
  );
}

const call = (phone: string) => void Linking.openURL(`tel:${phone}`);

/** The price, the home's name, who posted it, and its large figures. Signed out, the house asking to sign in stands above the figures. */
function Intro({
  listing,
  now,
  style,
  signIn,
}: {
  listing: PublicListing;
  now: Date;
  style: { paddingLeft: number; paddingRight: number };
  signIn: ReactNode;
}) {
  const c = useColors();
  const { amount, per } = priceParts(listing);
  const posted = postedByLine(listing, now);
  const { tiles, money } = headline(listing);
  const isPg = listing.propertyType === 'pg';
  return (
    <View style={[styles.intro, style]}>
      <View style={[styles.price, { backgroundColor: c.page }]}>
        <Text
          style={[textStyles.display, { color: c.ink }]}
          maxFontSizeMultiplier={displayMaxScale}
        >
          {amount}
          {per ? (
            <Text style={[textStyles.label, styles.per, { color: c.muted }]}> {per}</Text>
          ) : null}
        </Text>
        {isPg ? (
          <Text style={[textStyles.bodySmall, styles.under, { color: c.ink }]}>
            {pgRoomCards(listing).length > 0
              ? 'Rent per bed, in the cheapest room'
              : 'Rent per bed'}
          </Text>
        ) : null}
        <Text
          style={[textStyles.heading, styles.name, { color: c.ink }]}
          accessibilityRole="header"
        >
          {pageTitle(listing)}
        </Text>
        {posted ? (
          <Text style={[textStyles.bodySmall, styles.under, { color: c.muted }]}>{posted}</Text>
        ) : null}
      </View>
      {signIn ? <View style={styles.signIn}>{signIn}</View> : null}
      <HeadlineTiles tiles={tiles} money={money} />
    </View>
  );
}

/** The blocks between the card and "More details", in each kind's drawn order. */
function Body({
  listing,
  photos,
  bleed,
}: {
  listing: PublicListing;
  photos: readonly LabelledPhoto[];
  bleed: { left: number; right: number };
}) {
  const kind = pageKind(listing);
  const names = amenityNames(listing);
  const space = kind === 'commercial' ? officeSpace(listing) : null;
  const visits = visitsSection(listing);
  const isHome = kind === 'sale' || kind === 'rent';
  return (
    <>
      {isHome ? <Inside listing={listing} photos={photos} /> : null}
      <PgRooms rooms={pgRoomCards(listing)} />
      <RentIncludes includes={pgCharges(listing)?.includes ?? []} bleed={bleed} />
      {space ? <SpaceSection space={space} /> : null}
      <About listing={listing} chips={kind === 'sale' ? names : []} />
      {kind === 'land' ? (
        <LandSection floors={listing.floorsAllowed} rows={landRows(listing)} />
      ) : null}
      <Rules listing={listing} />
      {kind !== 'sale' && names.length > 0 ? (
        <Section title={kind === 'land' ? 'Features' : 'Amenities'}>
          <Chips names={names} />
        </Section>
      ) : null}
      {visits ? (
        <Section title="Visits and papers" gap={visits.note ? 0 : undefined}>
          <NotedFacts note={visits.note} rows={visits.rows} />
        </Section>
      ) : null}
    </>
  );
}

/** The photos after the cover, which is already at the top. */
function Inside({ listing, photos }: { listing: PublicListing; photos: readonly LabelledPhoto[] }) {
  const code = listing.listingCode;
  const rest = photos.slice(1);
  if (rest.length === 0) return null;
  return (
    <Section
      title="Inside"
      link={{
        label: listing.purpose === 'sale' && listing.isAvailable ? 'See all' : 'All photos',
        accessibilityLabel: 'See all photos',
        onPress: () => router.push(`/properties/${code}/photos`),
      }}
    >
      <PhotoMosaic
        photos={rest.map((photo) => photo.uri)}
        labels={rest.map((photo) => photo.label)}
        before={1}
        lead={listing.isAvailable ? 'left' : 'right'}
        onOpen={(index) =>
          router.push({ pathname: '/photos/[code]', params: { code, index: String(index + 1) } })
        }
      />
    </Section>
  );
}

function About({ listing, chips }: { listing: PublicListing; chips: readonly string[] }) {
  const c = useColors();
  const [isOpen, setOpen] = useState(false);
  const [isLong, setLong] = useState(false);
  const rows = aboutRows(listing);
  if (!listing.description && rows.length === 0 && chips.length === 0) return null;
  return (
    <Section title={aboutTitle(listing)} gap={listing.description ? 4 : undefined}>
      <View style={styles.about}>
        {listing.description ? (
          <View>
            <Text
              style={[textStyles.body, styles.description, { color: c.ink }]}
              numberOfLines={isOpen ? undefined : ABOUT_LINES}
              onTextLayout={(event) =>
                !isOpen && setLong(event.nativeEvent.lines.length >= ABOUT_LINES)
              }
            >
              {listing.description}
            </Text>
            {isLong ? (
              <TextLink
                label={isOpen ? 'Read less' : 'Read more'}
                onPress={() => setOpen((open) => !open)}
              />
            ) : null}
          </View>
        ) : null}
        {chips.length > 0 ? <Chips names={chips} /> : null}
        <FactRows facts={rows} />
      </View>
    </Section>
  );
}

function Rules({ listing }: { listing: PublicListing }) {
  const tiles = ruleTiles(listing);
  const rows = ruleRows(listing);
  if (tiles.length === 0 && rows.length === 0) return null;
  return (
    <Section title="House rules">
      <View style={styles.about}>
        {tiles.length > 0 ? <IconTiles tiles={tiles} columns={3} /> : null}
        <FactRows facts={rows} />
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  // Text inside text keeps the large price's tight spacing unless told otherwise.
  per: { letterSpacing: 0 },
  screen: { flex: 1 },
  // Over the foot of the photo.
  intro: { marginTop: -PHOTO_LAP },
  price: { padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  under: { marginTop: 2 },
  name: { marginTop: 6, fontFamily: fonts.bold },
  card: { marginTop: 12 },
  message: { marginTop: 12 },
  signIn: { marginTop: 12 },
  about: { gap: 16 },
  description: { lineHeight: textStyles.body.fontSize * 1.56 },
  report: { marginTop: 12, flexDirection: 'row', justifyContent: 'center' },
});
