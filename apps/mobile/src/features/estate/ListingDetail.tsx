import { useEffect, useRef, useState, type RefObject } from 'react';
import { router } from 'expo-router';
import { AccessibilityInfo, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Listing, PublicListing } from '@buybuild/contracts/types';
import { pgCharges, pgRoomCards, plotDrawing } from '@buybuild/utils/listing-highlights';
import { formatPhone, revealErrorMessage } from '@/features/reveals/contactState';
import { useEnquiry } from '@/features/reveals/EnquirySheet';
import { RevealSteps, SignInButtons } from '@/features/reveals/RevealSteps';
import { useContact } from '@/features/reveals/useContact';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { FactRows } from '@/features/ui/FactRows';
import { Icon } from '@/features/ui/Icon';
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
import { ContactCard, NumberState } from './detail/ContactCard';
import {
  aboutRows,
  aboutTitle,
  amenityNames,
  contactPoster,
  isOwnerVerified,
  keyFacts,
  landServices,
  moveInCost,
  ownerCard,
  pageKind,
  pageTitle,
  pgOnly,
  pgRows,
  placeLine,
  priceNote,
  ruleMarks,
  ruleRows,
  saleCost,
  similarFilters,
  spaceSections,
  staysInHome,
  tenantNames,
  visitsSection,
} from './detail/detailModel';
import { canMessage } from './detail/messageRules';
import { MessageOwnerSheet } from './detail/MessageOwner';
import { OwnControls, OwnFigures, OwnStrip } from './detail/OwnListingCards';
import { IconFacts, IconList, NotedFacts, Section } from './detail/parts';
import { PgRooms, RuleMarks } from './detail/PgSections';
import { PlotSides } from './detail/PlotSides';
import { SaveButton } from './detail/SaveButton';
import { SoldIntro, SoldNext } from './detail/SoldCards';
import { DetailHero, shareListing } from './DetailHero';
import { postedBy, priceParts, listingPhotos, type LabelledPhoto } from './listingDisplay';
import { ListingExtras } from './ListingExtras';
import { floorPlanUrls } from './listingPage';
import { ownerStatus } from './myListings';
import { NoteCard } from './NoteCard';
import { ownListingHref } from './ownListingCard';
import { toRouteParams } from './searchRoute';
import { canOpenContact, listingStanding, stickyAction } from './stickyAction';

/** Lines of "About this home" before Read more. */
const ABOUT_LINES = 4;
/** Long enough for the page above to finish leaving: iPhone cannot present a sheet over one still closing. */
const ASKED_DELAY_MS = 600;

export interface ListingDetailProps {
  listing: PublicListing;
  /** The viewer's own record of it, when they posted it: they see the page as buyers do, with their controls in place of the contact flow. */
  own?: Listing;
  /** Given when the check for the viewer's own home failed: the page offers it again, and no contact. */
  ownerCheck?: { isRetrying: boolean; retry: () => void };
  now: Date;
  /** Opened by "Contact owner" on the photos: the sheet that asks first comes up on its own. */
  isAsking?: boolean;
  onAsked?: () => void;
}

/**
 * A property's page: its photo, price and figures, what its kind of property
 * has to say, where it is, then who to talk to. The one main action stays at
 * the foot.
 *
 * The number is never in the listing: `useContact` asks for it, and only when
 * the buyer does (project rule). Give this a `key` of the listing's code.
 */
export function ListingDetail({
  listing,
  own,
  ownerCheck,
  now,
  isAsking = false,
  onAsked,
}: ListingDetailProps) {
  const deviceInsets = useSafeAreaInsets();
  const c = useColors();
  const isOwn = own !== undefined;
  const [isStripOpen, setStripOpen] = useState(true);
  const hasStrip = isOwn && isStripOpen;
  // The strip already fills the space under the clock, so the page below it starts at none.
  const insets = hasStrip ? { ...deviceInsets, top: 0 } : deviceInsets;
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

  const photos = listingPhotos(listing, API_BASE_URL);
  const plans = floorPlanUrls(listing, API_BASE_URL);
  const choice = stickyAction({
    standing: listingStanding(listing),
    isOwn,
    isRevealed: revealed !== undefined,
    contact: state,
    errorCode: contact.error instanceof ApiError ? contact.error.code : undefined,
    isOwnerUnknown: ownerCheck !== undefined,
  });

  // The sheet gives the answer; the page under it moves to the card that keeps it.
  const refusal =
    choice.kind === 'similar' && contact.error ? revealErrorMessage(contact.error) : undefined;
  const answer = shownPhone ? `${ownerName}, phone number ${formatPhone(shownPhone)}` : refusal;
  useEffect(() => {
    if (!answer) return;
    if (content.current) {
      card.current?.measureLayout(content.current, (_left, top) =>
        scroll.current?.scrollTo({ y: Math.max(0, top - insets.top), animated: false }),
      );
    }
    AccessibilityInfo.announceForAccessibility(answer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per answer; a change of inset is no new one
  }, [answer]);

  // Asked for from the photos, once it is known whether this viewer may ask.
  const canAsk = canOpenContact(choice);
  useEffect(() => {
    if (!isAsking || !canAsk) return;
    const timer = setTimeout(() => {
      onAsked?.();
      contact.open();
    }, ASKED_DELAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per asking; the callbacks are new each render
  }, [isAsking, canAsk]);

  const searchSimilar = () => {
    const params = Object.entries(toRouteParams(listing.purpose, similarFilters(listing)));
    const given = Object.fromEntries(
      params.filter((entry): entry is [string, string] => entry[1] !== undefined),
    );
    router.dismissTo({ pathname: '/properties', params: given });
  };
  const sides = { left: pageEdge + insets.left, right: pageEdge + insets.right };
  const padded = { paddingLeft: sides.left, paddingRight: sides.right };

  const contactCard = own ? (
    <OwnControls own={own} listing={listing} />
  ) : (
    <View ref={card} collapsable={false}>
      <ContactCard
        listing={listing}
        choice={choice}
        contact={contact}
        message={
          canMessage(listing.isAvailable, choice.kind) ? (
            <Button
              label="Send a message"
              variant="soft"
              size="small"
              isStretched
              onPress={enquiry.open}
            />
          ) : null
        }
        onCall={call}
      />
    </View>
  );

  const action = {
    none: null,
    search: <Button label="See similar homes" onPress={searchSimilar} />,
    similar: <Button label="See similar homes" onPress={searchSimilar} />,
    call: (
      <Button
        label={`Call ${ownerName}`}
        icon="phone"
        onPress={() => revealed && call(revealed.phone)}
      />
    ),
    check_owner: (
      <Button label="Try again" isLoading={ownerCheck?.isRetrying} onPress={() => ownerCheck?.retry()} />
    ),
    try: <Button label="Try this number" icon="lock" onPress={contact.open} />,
    sign_in: <Button label={`Contact ${poster}`} onPress={contact.open} />,
    reveal: (
      <Button
        label={`Contact ${poster}`}
        isLoading={contact.isRevealing || (choice.kind === 'reveal' && choice.isBusy)}
        onPress={contact.open}
      />
    ),
  }[choice.kind];

  return (
    <SafeAreaInsetsContext.Provider value={insets}>
      <View style={[styles.screen, { backgroundColor: c.surface }]}>
        {own && hasStrip ? (
          <OwnStrip own={own} topInset={deviceInsets.top} onClose={() => setStripOpen(false)} />
        ) : null}
        <ScrollView
          ref={scroll}
          // React Native's own type for this leaves out the null every ref starts with.
          innerViewRef={content as RefObject<View>}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.page}
          {...scrolling}
        >
          <DetailHero
            listing={listing}
            photos={photos.map((photo) => photo.uri)}
            planCount={plans.length}
            isOwn={isOwn}
          />
          <View style={[styles.intro, padded]}>
            {listing.isAvailable || isOwn ? (
              <Intro listing={listing} own={own} now={now} />
            ) : (
              <>
                <SoldIntro listing={listing} />
                <SoldNext listing={listing} now={now} onSeeAll={searchSimilar} />
              </>
            )}
            {own ? <OwnFigures own={own} listing={listing} /> : null}
            <Body listing={listing} photos={photos} own={own} />
            <ListingExtras
              listing={listing}
              plans={plans}
              now={now}
              hasPosterCard={!isOwn && ownerCard(listing) !== null}
              isOwn={isOwn}
              bleed={sides}
              contact={contactCard}
              onSeeAll={searchSimilar}
            />
          </View>
        </ScrollView>
        {/* While the strip is open the pale colour behind the clock is the strip's own. */}
        <StatusBarCover isShown={isScrolled} isPale={hasStrip} />
        {isOwn ? null : (
          <MessageOwnerSheet
            enquiry={enquiry}
            listing={listing}
            photo={photos[0]?.uri ?? null}
            onSimilar={searchSimilar}
          />
        )}

        {own ? (
          <StickyAction
            secondary={
              <Button label="Share" variant="secondary" onPress={() => shareListing(listing)} />
            }
          >
            <Button
              label="Edit listing"
              onPress={() => router.push(ownListingHref(own.id, own.status))}
            />
          </StickyAction>
        ) : (
          <StickyAction secondary={listing.isAvailable ? <SaveButton listing={listing} /> : null}>
            {action}
          </StickyAction>
        )}
        {isOwn ? null : (
          <Sheet
            isVisible={contact.isOpen && !['none', 'search', 'check_owner'].includes(choice.kind)}
            title={
              refusal
                ? 'No agents, please'
                : choice.kind === 'try'
                  ? 'No free numbers left'
                  : `${revealed ? 'Call' : 'Contact'} ${ownerName}`
            }
            onClose={close}
            footer={
              revealed ? (
                <Button label="Call now" icon="phone" onPress={() => call(revealed.phone)} />
              ) : !refusal && contact.state.kind === 'signed_out' ? (
                <SignInButtons contact={contact} />
              ) : undefined
            }
          >
            {revealed || refusal ? (
              <View style={styles.answer}>
                <NumberState
                  listing={listing}
                  choice={choice}
                  contact={contact}
                  onCall={call}
                  onSimilar={searchSimilar}
                />
                {revealed ? null : <Button label="Close" variant="secondary" onPress={close} />}
              </View>
            ) : (
              <RevealSteps contact={contact} who={`the ${poster}`} />
            )}
          </Sheet>
        )}
      </View>
    </SafeAreaInsetsContext.Provider>
  );
}

const call = (phone: string) => void Linking.openURL(`tel:${phone}`);

/** The price, the home's name, where it is and who posted it. */
function Intro({ listing, own, now }: { listing: PublicListing; own?: Listing; now: Date }) {
  const c = useColors();
  const note = priceNote(listing);
  const status = own && ownerStatus(own);
  const only = pgOnly(listing);
  return (
    <View style={[styles.price, { backgroundColor: c.page }]}>
      <View style={styles.amount}>
        <Text
          style={[textStyles.display, { color: c.ink }]}
          maxFontSizeMultiplier={displayMaxScale}
        >
          {priceParts(listing).amount}
        </Text>
        {note ? <Text style={[textStyles.note, { color: c.muted }]}>{note}</Text> : null}
      </View>
      {listing.propertyType === 'pg' ? (
        <Text style={[textStyles.bodySmall, { color: c.ink }]}>
          {pgRoomCards(listing).length > 0 ? 'Rent per bed, in the cheapest room' : 'Rent per bed'}
        </Text>
      ) : null}
      <Text style={[textStyles.heading, styles.name, { color: c.ink }]} accessibilityRole="header">
        {pageTitle(listing)}
      </Text>
      <Text style={[textStyles.bodySmall, { color: c.muted }]}>{placeLine(listing, now)}</Text>
      <View style={styles.tags}>
        {listing.listedBy ? <Badge label={postedBy(listing)} tone="tint" /> : null}
        {only ? <Badge label={only} tone="wait" /> : null}
        {status ? (
          <Badge label={status.label} tone={status.tone === 'success' ? 'good' : 'neutral'} />
        ) : null}
        {isOwnerVerified(listing) ? (
          <View style={styles.checked}>
            <Icon name="shield" size={18} color={c.good} />
            <Text style={[textStyles.noteStrong, { color: c.good }]}>Verified by Buy N Build</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** The cards between the price and the plans, in each kind's drawn order. */
function Body({
  listing,
  photos,
  own,
}: {
  listing: PublicListing;
  photos: readonly LabelledPhoto[];
  own?: Listing;
}) {
  const c = useColors();
  const kind = pageKind(listing);
  const facts = keyFacts(listing);
  const names = amenityNames(listing);
  const stays = staysInHome(listing);
  const cost = moveInCost(listing);
  const includes = pgCharges(listing)?.includes ?? [];
  const { money, food } = pgRows(listing);
  const drawing = plotDrawing(listing);
  const services = kind === 'land' ? landServices(listing) : [];
  const visits = visitsSection(listing);
  const price = saleCost(listing);
  const isSale = kind === 'sale';
  const about = <About listing={listing} own={own} />;
  return (
    <>
      {cost ? (
        <Section title="What you pay to move in">
          <FactRows facts={cost.rows} />
          {cost.total ? (
            <View style={[styles.total, { borderColor: c.line }]} accessible>
              <Text style={[textStyles.price, styles.words, { color: c.ink }]}>Total of these</Text>
              <Text style={[textStyles.price, { color: c.ink }]}>{cost.total}</Text>
            </View>
          ) : null}
        </Section>
      ) : null}
      <PgRooms rooms={pgRoomCards(listing)} money={money} />
      {drawing ? <PlotSides drawing={drawing} /> : null}
      {facts.length > 0 ? (
        <View style={[styles.facts, { backgroundColor: c.page }]}>
          <IconFacts facts={facts} />
        </View>
      ) : null}
      {isSale ? about : null}
      {includes.length > 0 ? (
        <Section title="Rent includes">
          <IconList names={includes} />
        </Section>
      ) : null}
      {food.length > 0 ? (
        <Section title="Food">
          <FactRows facts={food} />
        </Section>
      ) : null}
      <Rules listing={listing} />
      {stays ? (
        <Section title={kind === 'rent' || isSale ? 'What stays in the home' : 'What stays here'}>
          <View style={styles.about}>
            {stays.title ? (
              <Text style={[textStyles.rowTitle, { color: c.ink }]}>{stays.title}</Text>
            ) : null}
            {stays.items.length > 0 ? <IconList names={stays.items} /> : null}
          </View>
        </Section>
      ) : null}
      {spaceSections(listing).map((section) => (
        <Section key={section.title} title={section.title}>
          <FactRows facts={section.rows} />
        </Section>
      ))}
      {visits ? (
        <Section title={visits.title}>
          <NotedFacts note={visits.note} rows={visits.rows} />
        </Section>
      ) : null}
      {price.length > 0 ? (
        <Section title="What it costs">
          <FactRows facts={price} />
        </Section>
      ) : null}
      {kind === 'land' && listing.isAvailable && !own ? (
        <View style={styles.tip}>
          <NoteCard
            icon="document"
            title="See the papers before you pay"
            message="Ask for the sale deed, khata and tax receipt. Let a lawyer read them."
          />
        </View>
      ) : null}
      {services.length > 0 || names.length > 0 ? (
        <Section title={kind === 'land' ? 'At the plot' : 'What it has'}>
          <View style={styles.about}>
            {services.length > 0 ? <IconFacts facts={services} /> : null}
            {names.length > 0 ? <IconList names={names} /> : null}
          </View>
        </Section>
      ) : null}
      {isSale ? null : about}
      <Inside listing={listing} photos={photos} />
    </>
  );
}

/** The photos after the cover, which is already at the top. */
function Inside({ listing, photos }: { listing: PublicListing; photos: readonly LabelledPhoto[] }) {
  const code = listing.listingCode;
  const kind = pageKind(listing);
  const rest = photos.slice(1);
  if (rest.length === 0 || (kind !== 'sale' && kind !== 'rent')) return null;
  return (
    <Section
      title="Photos"
      link={{
        label: 'See all',
        accessibilityLabel: 'See all photos',
        onPress: () => router.push(`/properties/${code}/photos`),
      }}
    >
      <PhotoMosaic
        photos={rest.map((photo) => photo.uri)}
        labels={rest.map((photo) => photo.label)}
        before={1}
        onOpen={(index) =>
          router.push({ pathname: '/photos/[code]', params: { code, index: String(index + 1) } })
        }
      />
    </Section>
  );
}

function About({ listing, own }: { listing: PublicListing; own?: Listing }) {
  const c = useColors();
  const [isOpen, setOpen] = useState(false);
  const [isLong, setLong] = useState(false);
  const rows = aboutRows(listing);
  if (!listing.description && rows.length === 0) return null;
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
        <FactRows facts={rows} />
        {own ? (
          <TextLink
            label="Edit words"
            onPress={() => router.push(ownListingHref(own.id, own.status, 'basics'))}
          />
        ) : null}
      </View>
    </Section>
  );
}

function Rules({ listing }: { listing: PublicListing }) {
  const tenants = tenantNames(listing);
  const marks = ruleMarks(listing);
  const rows = ruleRows(listing);
  if (tenants.length === 0 && marks.length === 0 && rows.length === 0) return null;
  return (
    <Section
      title={tenants.length > 0 && listing.propertyType !== 'pg' ? 'Who can rent' : 'House rules'}
    >
      <View style={styles.rules}>
        {tenants.length > 0 ? (
          <View style={styles.tags}>
            {tenants.map((name) => (
              <Badge key={name} label={name} tone="good" />
            ))}
          </View>
        ) : null}
        {marks.length > 0 ? <RuleMarks marks={marks} /> : null}
        <FactRows facts={rows} />
      </View>
    </Section>
  );
}

const card = { borderRadius: radius.card, borderCurve: 'continuous' } as const;

const styles = StyleSheet.create({
  answer: { gap: 12, marginTop: -12 },
  screen: { flex: 1 },
  page: { paddingBottom: 20 },
  // Over the foot of the photo.
  intro: { marginTop: -PHOTO_LAP },
  price: { ...card, padding: 14 },
  amount: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
  },
  name: { marginTop: 4, fontFamily: fonts.bold },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 8,
    rowGap: 6,
    marginTop: 8,
  },
  checked: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  facts: { ...card, marginTop: 12, padding: 14 },
  total: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 6,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  words: { flex: 1 },
  tip: { marginTop: 12 },
  about: { gap: 14 },
  rules: { gap: 8 },
  description: { lineHeight: textStyles.body.fontSize * 1.5 },
});
