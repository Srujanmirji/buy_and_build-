import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { AgentApplicationStatus } from '@buybuild/contracts/types';
import { notificationsPath } from '@/features/navigation/sections';
import { applicationState, applicationSteps } from '@/features/professional/applicationState';
import { NO_BOARD_FILTERS } from '@/features/requirements/board';
import { budgetText, requirementKind } from '@/features/requirements/requirementDisplay';
import { useBoard } from '@/features/requirements/useRequirements';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { PICTURES } from '@/features/ui/pictures';
import { HeaderButton, ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { useSession } from '@/lib/sessionContext';
import { displayMaxScale, pageEdge, radius, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { ApplicationCard } from './ApplicationCard';
import { Block, Section, TipCard } from './post/parts';
import { BusinessOffer, FactRow, LinkRows, SellCounts, StepRow } from './SellParts';

/**
 * The Sell tab's header and its faces other than the hub: signed out, nothing
 * posted yet, and an agent or builder application in progress.
 */

const post = () => router.push('/sell/property');
const leads = () => router.push('/sell/leads');
const listings = () => router.push('/sell/listings');
const board = () => router.push('/requirements/board');
const listBusiness = () => router.push('/sell/service');
const yourBusiness = () => router.push('/sell/business');
/** With its anchor, so Back from the inbox is Account even if that tab was never opened. */
const inbox = () => router.push(notificationsPath('properties'), { withAnchor: true });

/** The Sell tab's header: its name, the way to the notifications, and what this face says first. */
export function SellHeader({
  title,
  message,
  picture,
  children,
}: {
  title?: string;
  message?: string;
  /** Beside the words; large text needs its room. */ picture?: ReactNode;
  children?: ReactNode;
}) {
  const c = useColors();
  const isStacked = useWindowDimensions().fontScale > stackFromScale;
  const { user } = useSession();
  return (
    <ScreenHeader
      title="Sell"
      right={user ? <HeaderButton icon="bell" label="Notifications" onPress={inbox} /> : undefined}
    >
      {title || children ? (
        <View style={styles.headRow}>
          <View style={styles.head}>
            {title ? (
              <Text
                style={[textStyles.display, { color: c.onHeader }]}
                accessibilityRole="header"
                maxFontSizeMultiplier={displayMaxScale}
              >
                {title}
              </Text>
            ) : null}
            {message ? (
              <Text style={[textStyles.bodySmall, { color: c.onHeader }]}>{message}</Text>
            ) : null}
            {children}
          </View>
          {isStacked ? null : picture}
        </View>
      ) : undefined}
    </ScreenHeader>
  );
}

/** Everything under the header: white cards, 12 apart. */
export function SellCards({ children }: { children: ReactNode }) {
  return <View style={styles.cards}>{children}</View>;
}

/** The card with the tab's one main button, and what posting means under it. */
export function PostCard({ note }: { note: string }) {
  const c = useColors();
  return (
    <Block>
      <Button label="Post a property" icon="plus" onPress={post} />
      <Text style={[textStyles.caption, styles.centre, { color: c.muted }]}>{note}</Text>
    </Block>
  );
}

const WITH_AN_ACCOUNT: { icon: IconName; title: string; note: string }[] = [
  { icon: 'plus', title: 'Post a property', note: 'For sale or rent, free' },
  { icon: 'phone', title: 'See who asked', note: 'Their name and number, so you can call' },
  { icon: 'pencil', title: 'Change it any time', note: 'Pause, edit or mark it sold' },
  // The board is closed to a new account (requirementState.ts), so its rule is said here.
  { icon: 'people', title: 'See what buyers want', note: 'Once your listing is live and checked' },
];

export function SellSignedOut() {
  const c = useColors();
  return (
    <>
      <SellHeader
        title="Your home, in front of buyers"
        message="Sign in with your phone number to start."
      />
      <SellCards>
        <Block>
          <Image
            source={PICTURES.villaBanner ?? undefined}
            style={styles.photo}
            accessibilityIgnoresInvertColors
          />
          <Button label="Sign in" onPress={() => router.push('/auth?next=%2Fsell')} />
          <Text style={[textStyles.caption, styles.centre, { color: c.muted }]}>
            New here? The same button makes your account.
          </Text>
        </Block>
        <Section title="With an account you can">
          <Block>
            {WITH_AN_ACCOUNT.map((reason) => (
              <FactRow key={reason.title} {...reason} />
            ))}
          </Block>
        </Section>
        <TipCard icon="lock" title="Your number stays hidden" tone="plain">
          It is not on the listing. A buyer has to ask for it, and you see who did.
        </TipCard>
      </SellCards>
    </>
  );
}

/** While it is not yet known which face this is: the parts every face has. */
export function SellLoading() {
  return (
    <>
      <SellHeader />
      <SellCards>
        <PostCard note="Free for owners, agents and builders." />
        <LoadingSkeleton label="Loading your Sell page" variant="row" />
      </SellCards>
    </>
  );
}

/** Where leads will show, while nobody has asked. */
export function NoLeadsYet() {
  const c = useColors();
  return (
    <Block>
      <View style={styles.noLeads}>
        <View style={[styles.circle, { backgroundColor: c.surface }]}>
          <Icon name="phone" size={21} color={c.ink} />
        </View>
        <Text style={[textStyles.bodySmall, styles.flex, { color: c.ink }]}>
          No leads yet. When a buyer asks for your number, you will see theirs here too.
        </Text>
      </View>
    </Block>
  );
}

const HOW: { title: string; note: string }[] = [
  { title: 'Tell us about it', note: 'What it is, where, the size and the price' },
  { title: 'Add photos', note: 'Three or more help buyers see each room' },
  {
    title: 'Go live',
    note: 'Owners go live straight away. We check posts by agents and builders first.',
  },
  {
    title: 'Buyers ask for your number',
    note: 'You see their name and number, so you can call back',
  },
];

const READY: { icon: IconName; title: string; note: string }[] = [
  { icon: 'camera', title: 'Photos', note: 'Front, hall, kitchen and rooms' },
  { icon: 'ruler', title: 'Size', note: 'Built-up area in sq ft' },
  { icon: 'rupee', title: 'Price', note: 'What you want for it' },
  { icon: 'document', title: 'Papers', note: 'Sale deed or tax receipt' },
];

/** Nothing posted and nobody asking: what posting brings. `extras` is the owner's application and business. */
export function SellNothingYet({ extras }: { extras: ReactNode }) {
  const c = useColors();
  return (
    <>
      <SellHeader
        title="Sell or rent out your place"
        message="You can stop and come back. Your answers are saved as you go."
      >
        <Image
          source={PICTURES.houseCut ?? undefined}
          style={styles.wideHouse}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
      </SellHeader>
      <SellCards>
        <PostCard note="Free for owners, agents and builders." />
        <Section title="How it works">
          <Block>
            {HOW.map((step, index) => (
              <FactRow key={step.title} number={index + 1} {...step} />
            ))}
          </Block>
        </Section>
        <Section title="Keep these ready">
          <View style={styles.ready}>
            {READY.map(({ icon, title, note }) => (
              <View key={title} style={[styles.readyTile, { backgroundColor: c.page }]} accessible>
                <View style={styles.readyHead}>
                  <Icon name={icon} size={20} color={c.ink} />
                  <Text style={[textStyles.rowTitle, styles.flex, { color: c.ink }]}>{title}</Text>
                </View>
                <Text style={[textStyles.caption, { color: c.muted }]}>{note}</Text>
              </View>
            ))}
          </View>
        </Section>
        <View style={styles.section}>
          <SectionTitle title="Leads" action={{ onPress: leads }} />
          <NoLeadsYet />
        </View>
        <Section title="More for you">
          <LinkRows
            rows={[
              {
                icon: 'people',
                title: 'Buyer requests',
                value: 'Opens once your listing is live and checked',
                onPress: board,
              },
              {
                icon: 'home',
                title: 'My listings',
                value: 'Everything you post shows here',
                onPress: listings,
              },
              {
                icon: 'wrench',
                title: 'List your business',
                value: 'For masons, plumbers, architects and more',
                onPress: listBusiness,
              },
            ]}
          />
        </Section>
        <Text style={[textStyles.caption, { color: c.muted }]}>
          Listed does not mean checked. Our team checks papers separately.
        </Text>
        {extras}
      </SellCards>
    </>
  );
}

/** The house beside the hub's headline. */
export function HouseBeside() {
  return (
    <Image
      source={PICTURES.houseCut ?? undefined}
      style={styles.sideHouse}
      resizeMode="contain"
      accessibilityIgnoresInvertColors
    />
  );
}

/** The hub shows a few requests; See requests opens the rest. */
const ASKS_SHOWN = 3;

/** What buyers want where the owner's listings are, and the way to a business page: under a seller's own listings. */
export function SellMore({ userId, city }: { userId: string | null; city: string | undefined }) {
  const c = useColors();
  // Refused until a listing is checked: then, or while it loads, only the words show.
  const wanted = useBoard(city ? userId : null, { ...NO_BOARD_FILTERS, city: city ?? '' }).data;
  return (
    <>
      <Section title="What buyers want">
        <Block>
          {wanted && wanted.total > 0 ? (
            <>
              <Text style={[textStyles.bodySmall, { color: c.ink }]}>
                {`${wanted.total} ${wanted.total === 1 ? 'person has' : 'people have'} said what they need in ${city}. If yours fits, write to them.`}
              </Text>
              <View style={[styles.asks, { borderColor: c.line }]}>
                {wanted.items.slice(0, ASKS_SHOWN).map((ask) => (
                  <View key={ask.id} style={styles.ask} accessible>
                    <Text style={[textStyles.bodySmall, { color: c.ink }]}>
                      {[requirementKind(ask), ask.localities[0]].filter(Boolean).join(', ')}
                    </Text>
                    <Text style={[textStyles.rowTitle, { color: c.ink }]}>
                      {budgetText(ask.budgetMinPaise, ask.budgetMaxPaise, ask.intent === 'rent')}
                    </Text>
                  </View>
                ))}
              </View>
            </>
          ) : (
            <Text style={[textStyles.bodySmall, { color: c.ink }]}>
              Buyers and tenants say what they are looking for. It opens once our team has checked a
              live listing, or approved you as an agent or builder.
            </Text>
          )}
          <Button label="See requests" size="small" isStretched variant="soft" onPress={board} />
        </Block>
      </Section>
      <View style={styles.offer}>
        <BusinessOffer onPress={listBusiness} />
      </View>
    </>
  );
}

export interface SellApplyingProps {
  application: AgentApplicationStatus;
  /** How many asked and how many are live, or their loading and error state. */
  counts: { asked: string; live: number } | null;
  countsProblem: ReactNode;
  /** The way to a shop's enquiries, under everything drawn. */
  extras: ReactNode;
}

/** An application that still needs something, first; the rest of the tab as rows. */
export function SellApplying({ application, counts, countsProblem, extras }: SellApplyingProps) {
  const c = useColors();
  const steps = applicationSteps(application);
  return (
    <>
      <SellHeader
        title={applicationState(application).title}
        picture={
          <Image
            source={PICTURES.commercial_office ?? undefined}
            style={styles.sideOffice}
            accessibilityIgnoresInvertColors
          />
        }
      />
      <SellCards>
        <ApplicationCard application={application} />
        {steps.length > 0 ? (
          <Section title="Where it stands">
            <Block>
              {steps.map((step) => (
                <StepRow key={step.title} {...step} />
              ))}
            </Block>
          </Section>
        ) : null}
        <Section title="Your posts">
          {counts ? <SellCounts asked={counts.asked} live={counts.live} /> : countsProblem}
          <Button label="Post a property" variant="dark" onPress={post} />
          <Text style={[textStyles.caption, styles.centre, { color: c.muted }]}>
            We check posts by agents and builders before buyers see them.
          </Text>
          <LinkRows
            rows={[
              { icon: 'people', title: 'Leads', value: 'See everyone who asked', onPress: leads },
              {
                icon: 'home',
                title: 'My listings',
                value: 'Edit, pause or mark sold',
                onPress: listings,
              },
              {
                icon: 'pencil',
                title: 'Buyer requests',
                value: 'What buyers and tenants need',
                onPress: board,
              },
              {
                icon: 'wrench',
                title: 'Your business',
                value: 'Change your business page',
                onPress: yourBusiness,
              },
            ]}
          />
        </Section>
        {extras}
      </SellCards>
    </>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  head: { flex: 1, gap: 6 },
  sideHouse: { width: 160, height: 100, marginRight: -8 },
  wideHouse: { width: '100%', height: 180, marginTop: 6 },
  sideOffice: { width: 104, height: 104, borderRadius: radius.control },
  asks: { gap: 12, paddingTop: 12, borderTopWidth: 1 },
  ask: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12 },
  flex: { flex: 1 },
  centre: { textAlign: 'center' },
  cards: { paddingHorizontal: pageEdge, paddingTop: 12, gap: 12 },
  section: { marginTop: 8, gap: 12 },
  offer: { marginTop: 8 },
  photo: { width: '100%', height: 180, borderRadius: radius.control },
  noLeads: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  circle: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ready: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  readyTile: {
    flexGrow: 1,
    flexBasis: '40%',
    padding: 14,
    gap: 6,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  readyHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
