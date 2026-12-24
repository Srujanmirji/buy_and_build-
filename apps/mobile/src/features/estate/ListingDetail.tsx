import { useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { AccessibilityInfo, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PublicListing } from '@buybuild/contracts/types';
import { formatPhone, formatPhoneShort, revealedNote, revealErrorMessage, revealNote } from '@/features/reveals/contactState';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { RevealSteps } from '@/features/reveals/RevealSteps';
import { useContact, type Contact } from '@/features/reveals/useContact';
import { Button } from '@/features/ui/Button';
import { FactRows } from '@/features/ui/FactRows';
import { PhotoMosaic } from '@/features/ui/PhotoMosaic';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { Sheet } from '@/features/ui/Sheet';
import { StatTrio } from '@/features/ui/StatTrio';
import { StickyAction } from '@/features/ui/StickyAction';
import { TextLink } from '@/features/ui/TextLink';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { API_BASE_URL } from '@/lib/config';
import { useColors } from '@/lib/useColors';
import { pageEdge, textStyles } from '@/lib/theme';
import { DetailHero } from './DetailHero';
import { cardPrice, cardTitle } from './listingCard';
import { photoUrls } from './listingDisplay';
import { ListingExtras } from './ListingExtras';
import { aboutFacts, homeStats, listedLine, posterLine } from './listingPage';

/** Lines of "About this home" before Read more. */
const ABOUT_LINES = 4;
/** The price bar comes in as the main button scrolls off: 660 down a page whose button ends at 710. */
const BAR_BEFORE_BUTTON_END = 50;
/** The bar above its bottom padding, with a one-line button; measured once it is drawn. */
const BAR_HEIGHT = 72;
/** The buyer is told this before revealing: the number goes both ways. */
const WHO = 'the owner';

type Revealed = NonNullable<Contact['revealed']>;

export interface ListingDetailProps {
  listing: PublicListing;
  /** The viewer posted it: they see it as buyers do, without the contact flow. */
  isOwn: boolean;
  now: Date;
}

/**
 * A property's page. The price stands over the photo until the buyer reveals
 * the number; then the number does, and the price moves below it.
 *
 * The number is never in the listing: `useContact` asks for it, and only when
 * the buyer does (project rule). Give this a `key` of the listing's code.
 */
export function ListingDetail({ listing, isOwn, now }: ListingDetailProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollView>(null);
  const { isScrolled, scrolling } = useScrolled();
  const hero = useRef<View>(null);
  const mainButton = useRef<View>(null);
  const [buttonEnd, setButtonEnd] = useState<number | null>(null);
  const [barHeight, setBarHeight] = useState(BAR_HEIGHT + Math.max(24, insets.bottom + 16));
  const [isPastButton, setPastButton] = useState(false);
  const contact = useContact('listing', listing.listingCode);
  const { state, revealed, close } = contact;

  // The number replaces the price at the top, but the tap may have come from the bar at the bottom.
  const shownPhone = revealed?.phone;
  // The server's name for a listing is its title; this is the person who posted it.
  const ownerName = listing.sellerName ?? WHO;
  const shownName = revealed && ownerName;
  useEffect(() => {
    if (!shownPhone) return;
    close();
    scroll.current?.scrollTo({ y: 0, animated: false });
    AccessibilityInfo.announceForAccessibility(`${shownName}, phone number ${formatPhone(shownPhone)}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per number shown; `close` is new each render
  }, [shownPhone, shownName]);

  const photos = photoUrls(listing, API_BASE_URL);
  const { amount, unit } = cardPrice(listing);
  const title = cardTitle(listing);
  const stats = homeStats(listing);

  const action = revealed ? (
    <Button label={`Call ${ownerName}`} onPress={() => call(revealed.phone)} />
  ) : (
    <Button
      label="Reveal number"
      isLoading={state.kind === 'loading' || contact.isRevealing}
      onPress={contact.open}
    />
  );
  // The hero starts the page, so a place in it is a scroll offset. Measured when
  // either is laid out: longer words above move the button without resizing it.
  const measureButton = () => {
    if (!hero.current) return;
    mainButton.current?.measureLayout(hero.current, (_x, y, _width, height) => setButtonEnd(y + height));
  };
  const heroAction = (
    <View ref={mainButton} onLayout={measureButton}>
      {action}
    </View>
  );

  return (
    <View style={styles.screen}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        ref={scroll}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: isOwn ? Math.max(32, insets.bottom + 16) : barHeight }}
        scrollEventThrottle={16}
        onScroll={(event) => {
          scrolling.onScroll(event);
          setPastButton(buttonEnd !== null && event.nativeEvent.contentOffset.y > buttonEnd - BAR_BEFORE_BUTTON_END);
        }}
      >
        <View ref={hero} onLayout={measureButton}>
          {revealed ? (
            <RevealedHero listing={listing} photos={photos} revealed={revealed}>
              {heroAction}
            </RevealedHero>
          ) : (
            <DetailHero listing={listing} photos={photos} title={amount} titleUnit={unit ?? undefined} line={title} detail={listedLine(listing)}>
              {isOwn ? (
                <Text style={[textStyles.caption, { color: c.muted }]}>
                  This is your listing, as buyers see it. They reveal your number from here.
                </Text>
              ) : (
                <>
                  {heroAction}
                  <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>{revealNote(state, WHO)}</Text>
                  {/* With the sheet up, the sheet says it. */}
                  {contact.error && !contact.isOpen ? (
                    <Text style={[textStyles.caption, styles.note, { color: c.danger }]} accessibilityRole="alert">
                      {revealErrorMessage(contact.error)}
                    </Text>
                  ) : null}
                </>
              )}
            </DetailHero>
          )}
        </View>

        <View style={{ paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }}>
          {revealed ? (
            <View style={styles.price}>
              <Text style={[textStyles.title, { color: c.ink }]}>
                {amount}
                {unit ? <Text style={[textStyles.heading, { color: c.inkSoft }]}> {unit}</Text> : null}
              </Text>
              <Text style={[textStyles.headingLight, { color: c.ink }]}>{title}</Text>
            </View>
          ) : null}
          {stats.length > 0 ? (
            <View style={revealed ? styles.statsAfterPrice : styles.stats}>
              <StatTrio stats={stats} />
            </View>
          ) : null}

          <Inside listing={listing} photos={photos} />
          <About listing={listing} />
          <ListingExtras listing={listing} now={now} />

          {isOwn ? null : (
            <View style={styles.report}>
              <ReportOrBlock subject={{ kind: 'listing', code: listing.listingCode }} />
            </View>
          )}
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />

      {isOwn ? null : (
        <>
          <StickyAction isShown={isPastButton} price={amount} onHeight={setBarHeight}>
            {action}
          </StickyAction>
          <Sheet isVisible={contact.isOpen && !revealed} title={`Contact ${ownerName}`} onClose={close}>
            <RevealSteps contact={contact} who={WHO} />
          </Sheet>
        </>
      )}
    </View>
  );
}

const call = (phone: string) => void Linking.openURL(`tel:${phone}`);

/** The hero once the number was given. Only ever drawn with the answer to a reveal. */
function RevealedHero({
  listing,
  photos,
  revealed,
  children,
}: {
  listing: PublicListing;
  photos: readonly string[];
  revealed: Revealed;
  children: React.ReactNode;
}) {
  const c = useColors();
  const second = revealed.secondaryPhone;
  return (
    <DetailHero
      listing={listing}
      photos={photos}
      title={formatPhoneShort(revealed.phone)}
      titleLabel={`Phone number ${formatPhone(revealed.phone)}`}
      isTitleSelectable
      line={listing.sellerName ?? 'The owner'}
      detail={posterLine(listing)}
    >
      {children}
      <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>{revealedNote(revealed, WHO)}</Text>
      {/* A listing's second number comes only with the first. */}
      {second ? <Button label={`Also ${formatPhone(second)}`} variant="secondary" onPress={() => call(second)} /> : null}
    </DetailHero>
  );
}

/** The photos after the cover, which is already the hero. */
function Inside({ listing, photos }: { listing: PublicListing; photos: readonly string[] }) {
  const insets = useSafeAreaInsets();
  const code = listing.listingCode;
  if (photos.length < 2) return null;
  return (
    <View style={styles.inside}>
      <SectionTitle title="Inside" action={{ label: 'All photos', onPress: () => router.push(`/properties/${code}/photos`) }} />
      <PhotoMosaic
        photos={photos.slice(1)}
        before={1}
        bleed={pageEdge + insets.left}
        onOpen={(index) => router.push({ pathname: '/photos/[code]', params: { code, index: String(index + 1) } })}
      />
    </View>
  );
}

function About({ listing }: { listing: PublicListing }) {
  const c = useColors();
  const [isOpen, setOpen] = useState(false);
  const [isLong, setLong] = useState(false);
  const facts = aboutFacts(listing);
  if (!listing.description && facts.length === 0) return null;
  return (
    <View style={styles.about}>
      <SectionTitle title="About this home" />
      {listing.description ? (
        <Text
          style={[textStyles.body, styles.description, { color: c.inkSoft }]}
          numberOfLines={isOpen ? undefined : ABOUT_LINES}
          onTextLayout={(event) => !isOpen && setLong(event.nativeEvent.lines.length >= ABOUT_LINES)}
        >
          {listing.description}
        </Text>
      ) : null}
      {isLong ? <TextLink label={isOpen ? 'Read less' : 'Read more'} onPress={() => setOpen((open) => !open)} /> : null}
      {facts.length > 0 ? (
        <View style={styles.facts}>
          <FactRows facts={facts} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  note: { textAlign: 'center' },
  price: { marginTop: 44, gap: 4 },
  stats: { marginTop: 44 },
  statsAfterPrice: { marginTop: 28 },
  inside: { marginTop: 44, gap: 12 },
  about: { marginTop: 52 },
  description: { marginTop: 12 },
  facts: { marginTop: 28 },
  report: { marginTop: 28 },
});
