import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { AgentApplicationStatus } from '@buybuild/contracts/types';
import { applicationState } from '@/features/professional/applicationState';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { displayMaxScale, pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { ApplicationCard } from './ApplicationCard';
import { applyingTitleLook } from './sellFace';
import { Art, LinkRows, PromoTile, SellCounts } from './SellParts';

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

/**
 * The blue header of the Sell tab. `overlap` is the tint under its words for the
 * card that sits on it; a picture reaches down through it and the header's 24.
 */
export function SellHeader({ overlap, children }: { overlap: number; children: ReactNode }) {
  return (
    <ScreenHeader tone="properties" top={16} overlap={overlap}>
      {/* The header spaces its children 18 down; the drawing starts them at the top. */}
      <View style={styles.head}>{children}</View>
    </ScreenHeader>
  );
}

export function PageName() {
  const c = useColors();
  return (
    <Text style={[textStyles.titleSmall, { color: c.ink }]} accessibilityRole="header">
      Sell
    </Text>
  );
}

/** The card over the header's foot that holds the one orange button. */
export function PostCard({ lift, children }: { lift: number; children: ReactNode }) {
  return (
    <View style={styles.inset}>
      <OverlapCard lift={lift}>{children}</OverlapCard>
    </View>
  );
}

const WITH_AN_ACCOUNT: { icon: IconName; title: string }[] = [
  { icon: 'tag', title: 'Post a property' },
  { icon: 'user', title: 'See your leads' },
  { icon: 'document', title: 'See what buyers want' },
];

export function SellSignedOut() {
  const c = useColors();
  return (
    <>
      <SellHeader overlap={12}>
        <Text
          style={[textStyles.display, styles.signInTitle, { color: c.ink }]}
          accessibilityRole="header"
          maxFontSizeMultiplier={displayMaxScale}
        >
          Sign in to sell
        </Text>
        <Text style={[textStyles.body, styles.signInWords, { color: c.ink }]}>
          Post a property, see who asked for your number and manage your listings, here and on the
          website.
        </Text>
        <View style={styles.guestHouse}>
          <Art name="houseCut" width={404} crop={20} />
        </View>
      </SellHeader>
      <PostCard lift={36}>
        <Button label="Sign in" onPress={() => router.push('/auth?next=%2Fsell')} />
      </PostCard>
      <View style={[styles.inset, styles.reasons]}>
        <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
          With an account you can
        </Text>
        <View style={styles.reasonList}>
          {WITH_AN_ACCOUNT.map((reason, index) => (
            <View
              key={reason.title}
              style={[styles.reason, index > 0 && [styles.rule, { borderColor: c.line }]]}
            >
              <View style={[styles.plate, { backgroundColor: c.properties }]}>
                <Icon name={reason.icon} size={22} color={c.ink} />
              </View>
              <Text style={[textStyles.rowTitle, styles.reasonTitle, { color: c.ink }]}>
                {reason.title}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </>
  );
}

/** While it is not yet known which face this is: the parts every face has. */
export function SellLoading() {
  return (
    <>
      <SellHeader overlap={16}>
        <PageName />
      </SellHeader>
      <PostCard lift={40}>
        <Button label="Post a property" icon="plus" onPress={post} />
      </PostCard>
      <View style={[styles.inset, styles.loading]}>
        <LoadingSkeleton label="Loading your Sell page" variant="row" />
      </View>
    </>
  );
}

/** Where leads will show, while nobody has asked. */
export function NoLeadsYet() {
  const c = useColors();
  return (
    <View style={[styles.waiting, { backgroundColor: c.ink }]}>
      <Icon name="phone" size={30} color={c.onInk} />
      <Text style={[textStyles.body, styles.flex, { color: c.onInk }]}>
        When a buyer asks for your number, they appear here with theirs, so you can call back.
      </Text>
    </View>
  );
}

/** Nothing posted and nobody asking: what posting brings. `extras` is the owner's application and business. */
export function SellNothingYet({ extras }: { extras: ReactNode }) {
  const c = useColors();
  return (
    <>
      <SellHeader overlap={16}>
        <PageName />
        <Text
          style={[textStyles.display, styles.newTitle, { color: c.ink }]}
          accessibilityRole="header"
          maxFontSizeMultiplier={displayMaxScale}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          Nothing posted yet
        </Text>
        <Text style={[textStyles.body, styles.newWords, { color: c.ink }]}>
          What you post shows here, with how many people asked about it.
        </Text>
        <View style={styles.street}>
          <View style={styles.tower}>
            <Art name="officeCut" width={236} />
          </View>
          <View style={styles.villa}>
            <Art name="villaCut" width={344} crop={4} />
          </View>
        </View>
      </SellHeader>
      <PostCard lift={40}>
        <Button label="Post a property" icon="plus" onPress={post} />
        <Text style={[textStyles.note, styles.newNote, { color: c.muted }]}>
          For sale or rent. Owners’ listings go live straight away. Agents’ and builders’ wait for
          our approval.
        </Text>
      </PostCard>
      <View style={[styles.inset, styles.counts]}>
        <SellCounts asked="0" live={0} />
      </View>
      <View style={[styles.inset, styles.leads]}>
        <SectionTitle title="Recent leads" action={{ onPress: leads }} />
        <View style={styles.noLeads}>
          <NoLeadsYet />
        </View>
      </View>
      <View style={[styles.inset, styles.manage]}>
        <LinkRows rows={[{ title: 'Your listings', value: 'Manage', onPress: listings }]} />
      </View>
      <View style={[styles.inset, styles.promos]}>
        <PromoTile
          size="full"
          title="Buyer requirements"
          message="Buyers and tenants post what they are looking for. Respond with a message, and a listing of yours if one fits."
          tone="properties"
          art="houseCut"
          artWidth={300}
          artSide="right"
          artInset={-10}
          artCrop={14}
          minHeight={290}
          onPress={board}
        />
        <PromoTile
          size="full"
          title="List your business"
          message="People who need your work can find you"
          messageWidth="52%"
          tone="services"
          art="engineerCut"
          artWidth={158}
          artSide="right"
          artInset={6}
          artCrop={66}
          isArtBeside
          minHeight={168}
          onPress={listBusiness}
        />
      </View>
      <View style={[styles.inset, styles.verified]}>
        <Text style={[textStyles.note, { color: c.muted }]}>
          Being listed is not being verified. A verified badge is something our team adds after
          checking.
        </Text>
      </View>
      {extras}
    </>
  );
}

export interface SellApplyingProps {
  application: AgentApplicationStatus;
  /** How many asked and how many are live, or their loading and error state. */
  counts: { asked: string; live: number } | null;
  countsProblem: ReactNode;
}

/** An application that still needs something, first; the rest of the tab as rows. */
export function SellApplying({ application, counts, countsProblem }: SellApplyingProps) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const { title } = applicationState(application);
  const look = applyingTitleLook(title, fontScale);
  return (
    <>
      <SellHeader overlap={44}>
        <View style={styles.applying}>
          <View style={styles.office}>
            <Art name="officeCut" width={256} />
          </View>
          <PageName />
          <Text
            style={[
              look.isLongWord ? textStyles.pageTitle : textStyles.display,
              styles.applyingTitle,
              { width: look.width, color: c.ink },
            ]}
            accessibilityRole="header"
            maxFontSizeMultiplier={displayMaxScale}
          >
            {title}
          </Text>
        </View>
      </SellHeader>
      <PostCard lift={68}>
        {/* This card is drawn with 18 inside; `OverlapCard` leaves 16. */}
        <View style={styles.application}>
          <ApplicationCard application={application} />
        </View>
      </PostCard>
      <View style={[styles.inset, styles.applyingPost]}>
        <Button label="Post a property" icon="plus" onPress={post} />
        <Text style={[textStyles.note, styles.approvalNote, { color: c.muted }]}>
          For sale or rent. Agents’ and builders’ listings wait for our approval before they go live.
        </Text>
      </View>
      <View style={[styles.inset, styles.applyingCounts]}>
        {counts ? <SellCounts asked={counts.asked} live={counts.live} isStrong /> : countsProblem}
      </View>
      <View style={[styles.inset, styles.applyingRows]}>
        <LinkRows
          rows={[
            { title: 'Leads', value: 'See all', onPress: leads },
            { title: 'Your listings', value: 'Manage', onPress: listings },
            { title: 'Buyer requirements', value: 'Open board', onPress: board },
            { title: 'Your business', value: 'Manage', onPress: yourBusiness },
          ]}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  inset: { paddingHorizontal: pageEdge },
  flex: { flex: 1 },
  head: { marginTop: -18 },
  signInTitle: { marginTop: 4 },
  signInWords: { marginTop: 8 },
  // Each picture reaches past the margins and down to the tint's foot.
  guestHouse: { alignSelf: 'flex-start', marginTop: 100, marginLeft: 4 - pageEdge, marginBottom: -36 },
  reasons: { paddingTop: 24 },
  reasonList: { marginTop: 8 },
  reason: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 9 },
  rule: { borderTopWidth: 1 },
  plate: {
    width: 44,
    height: 44,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reasonTitle: { flex: 1 },
  newTitle: { marginTop: 10 },
  newWords: { marginTop: 10 },
  street: { height: 231 * scale, marginTop: 24, marginHorizontal: -pageEdge, marginBottom: -40 },
  tower: { position: 'absolute', left: -34 * scale, bottom: 0 },
  villa: { position: 'absolute', right: -58 * scale, bottom: 0 },
  newNote: { marginTop: 12 },
  counts: { paddingTop: 16 },
  leads: { paddingTop: 26 },
  loading: { paddingTop: 28 },
  noLeads: { marginTop: 6 },
  application: { padding: 2 },
  waiting: {
    flexDirection: 'row',
    gap: 16,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 20,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 22,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  manage: { paddingTop: 14 },
  promos: { paddingTop: 32, gap: 12 },
  verified: { paddingTop: 18 },
  // The words and the picture share the 276 the drawing gives the header's inside.
  applying: { minHeight: 276 * scale },
  office: { position: 'absolute', right: -pageEdge - 34 * scale, bottom: -68 },
  applyingTitle: { marginTop: 12 },
  applyingPost: { paddingTop: 24 },
  approvalNote: { marginTop: 10 },
  applyingCounts: { paddingTop: 20 },
  applyingRows: { paddingTop: 24 },
});
