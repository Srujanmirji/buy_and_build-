import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MyListingRow } from '@/features/estate/MyListingRow';
import { RefreshError } from '@/features/estate/RefreshError';
import { askedByCode, askedThisMonth } from '@/features/estate/myListings';
import { useMyListings } from '@/features/estate/useListings';
import { LeadRow } from '@/features/reveals/LeadRow';
import { useReceivedRevealCounts, useReceivedReveals } from '@/features/reveals/useReveals';
import { AgentApplicationCard } from '@/features/professional/AgentApplicationCard';
import { useMyAgentApplication } from '@/features/professional/useMyAgentApplication';
import { MyBusinessRow } from '@/features/trades/MyBusinessRow';
import { useMyProviders } from '@/features/trades/useProviders';
import { Button } from '@/features/ui/Button';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles, refreshColors } from '@/lib/theme';

/** The hub shows the latest few; See all and Manage open the full lists. */
const PREVIEW = 3;

/**
 * The Sell tab (screen 9): a place, not an action. Post a property first,
 * then two numbers the API really has (no view counts: views aren't
 * recorded), recent leads with Call, and the owner's listings.
 *
 * Three requests in parallel, none per row: listings, received leads, and
 * the per-listing counts.
 */
export default function Sell() {
  const c = useColors();
  const { user, isRestoring } = useSession();
  const userId = user?.id ?? null;
  const listings = useMyListings(userId);
  const leads = useReceivedReveals(userId);
  const counts = useReceivedRevealCounts(userId);
  const providers = useMyProviders(userId);
  const application = useMyAgentApplication(userId);

  if (isRestoring) return null;

  if (!user) {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.signedOut}>
        <ScreenState
          kind="empty"
          title="Sign in to sell"
          message="Post a property, see who asked for your number and manage your listings, here and on the website."
          action={{ label: 'Sign in', onPress: () => router.push('/auth?next=%2Fsell') }}
        />
      </ScrollView>
    );
  }

  const asked = askedByCode(counts.data);
  const liveCount = listings.data?.filter((listing) => listing.status === 'published').length;
  const isRefreshing = listings.isRefetching || leads.isRefetching || counts.isRefetching || providers.isRefetching || application.isRefetching;
  const refresh = () => {
    void listings.refetch();
    void leads.refetch();
    void counts.refetch();
    void providers.refetch();
    void application.refetch();
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: c.page }}
      contentContainerStyle={styles.page}
      refreshControl={<RefreshControl {...refreshColors} refreshing={isRefreshing} onRefresh={refresh} />}
    >
      <View style={styles.post}>
        <Button label="Post a property" onPress={() => router.push('/sell/property')} />
        <Text style={[textStyles.footnote, { color: c.muted }]}>
          {application.data
            ? 'For sale or rent. Agents’ and builders’ listings wait for our approval before they go live.'
            : 'For sale or rent. Owners’ listings go live straight away. Agents’ and builders’ wait for our approval.'}
        </Text>
      </View>

      {application.data ? <AgentApplicationCard application={application.data} /> : null}
      {application.error && !application.data ? (
        <RefreshError message={application.error.message} onRetry={() => void application.refetch()} />
      ) : null}

      <View style={styles.stats}>
        <Stat
          value={leads.data ? askedThisMonth(leads.data.items, new Date()) : null}
          label="people asked for your number this month"
        />
        <Stat value={liveCount === undefined ? null : String(liveCount)} label={liveCount === 1 ? 'listing live' : 'listings live'} />
      </View>

      <Section title="Recent leads" link={{ label: 'See all', onPress: () => router.push('/sell/leads') }}>
        {leads.isPending ? <LoadingSkeleton label="Loading leads" variant="row" count={2} /> : null}
        {leads.error && !leads.data ? (
          <ScreenState
            kind="error"
            title="Couldn’t load your leads"
            message={leads.error.message}
            action={{ label: 'Try again', onPress: () => void leads.refetch() }}
          />
        ) : null}
        {leads.error && leads.data ? (
          <RefreshError message={leads.error.message} onRetry={() => void leads.refetch()} />
        ) : null}
        {leads.data?.items.length === 0 ? (
          <Text style={[textStyles.subheadline, { color: c.muted }]}>
            When a buyer asks for your number, they appear here with theirs, so you can call back.
          </Text>
        ) : null}
        {leads.data?.items.slice(0, PREVIEW).map((lead) => <LeadRow key={lead.id} lead={lead} />)}
      </Section>

      <Section title="Your listings" link={{ label: 'Manage', onPress: () => router.push('/sell/listings') }}>
        {listings.isPending ? <LoadingSkeleton label="Loading your listings" variant="row" count={2} /> : null}
        {listings.error && !listings.data ? (
          <ScreenState
            kind="error"
            title="Couldn’t load your listings"
            message={listings.error.message}
            action={{ label: 'Try again', onPress: () => void listings.refetch() }}
          />
        ) : null}
        {listings.error && listings.data ? (
          <RefreshError message={listings.error.message} onRetry={() => void listings.refetch()} />
        ) : null}
        {listings.data?.length === 0 ? (
          <Text style={[textStyles.subheadline, { color: c.muted }]}>
            Nothing posted yet. What you post shows here, with how many people asked about it.
          </Text>
        ) : null}
        {listings.data?.slice(0, PREVIEW).map((listing) => (
          <MyListingRow key={listing.id} listing={listing} askedCount={asked(listing.listingCode)} />
        ))}
      </Section>

      <Section title="Buyer requirements" link={{ label: 'Open board', onPress: () => router.push('/requirements/board') }}>
        <Text style={[textStyles.subheadline, { color: c.muted }]}>
          Buyers and tenants post what they are looking for. Respond with a message, and a listing of yours if one fits.
        </Text>
      </Section>

      <Section title="Your business">
        {providers.isPending ? <LoadingSkeleton label="Loading your businesses" variant="row" count={1} /> : null}
        {providers.error && !providers.data ? (
          <ScreenState
            kind="error"
            title="Couldn’t load your businesses"
            message={providers.error.message}
            action={{ label: 'Try again', onPress: () => void providers.refetch() }}
          />
        ) : null}
        {providers.error && providers.data ? (
          <RefreshError message={providers.error.message} onRetry={() => void providers.refetch()} />
        ) : null}
        {providers.data?.map((business) => <MyBusinessRow key={business.listingCode} business={business} />)}
        <TextLink label="List your business" onPress={() => router.push('/sell/service')} />
      </Section>

      <Text style={[textStyles.footnote, { color: c.muted }]}>
        Being listed is not being verified. A verified badge is something our team adds after checking.
      </Text>
    </ScrollView>
  );
}

function Stat({ value, label }: { value: string | null; label: string }) {
  const c = useColors();
  return (
    <View style={[styles.stat, { backgroundColor: c.surfaceDim }]} accessible accessibilityLabel={`${value ?? 'Loading'} ${label}`}>
      <Text style={[textStyles.title, { color: c.ink }]}>{value ?? '–'}</Text>
      <Text style={[textStyles.footnote, { color: c.muted }]}>{label}</Text>
    </View>
  );
}

function Section({
  title,
  link,
  children,
}: {
  title: string;
  link?: { label: string; onPress: () => void };
  children: ReactNode;
}) {
  const c = useColors();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={[textStyles.section, { color: c.ink }]} accessibilityRole="header">
          {title}
        </Text>
        {link ? <TextLink label={link.label} onPress={link.onPress} /> : null}
      </View>
      {children}
    </View>
  );
}

function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.link} hitSlop={4}>
      <Text style={[textStyles.headline, { color: c.actionText }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  signedOut: { flexGrow: 1, padding: 20 },
  page: { padding: 20, paddingBottom: 40, gap: 28 },
  post: { gap: 8 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  stat: { flexGrow: 1, flexBasis: 140, padding: 14, gap: 2, borderRadius: radius.card, borderCurve: 'continuous' },
  section: { gap: 12 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  link: { minHeight: minTouch, justifyContent: 'center', alignSelf: 'flex-start' },
});
