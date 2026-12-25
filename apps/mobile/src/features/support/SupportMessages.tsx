import { useState } from 'react';
import { router, useSegments } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { MySupportTicket } from '@buybuild/contracts/types';
import { CardLine, RowCard } from '@/features/account/RowCard';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { formatShortDate } from '@/lib/dates';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { longDay, splitTickets, STATUS_WORDS } from './myTickets';
import { useMyTickets } from './useMyTickets';

/** How far the first card stands up over the header. */
const LIFT = 76;
const BADGE_TONES = { open: 'properties', answered: undefined, closed: 'neutral' } as const;

const open = (ticket: MySupportTicket) => router.push(`/support/${ticket.ticketCode}`);
const writeToUs = () => router.push('/support/new');

/** The messages this person sent our team, and which have an answer. */
export function SupportMessages() {
  const c = useColors();
  const { uncheckedReason } = useSession();
  const bottomInset = useBottomInset();
  const tabSpace = useTabBarSpace();
  // From Account it is in that tab's stack, under the bar; from a form or a sheet it is a page of its own.
  // Kept from the first draw: the segments are the page on top's, not this one's.
  const segments = useSegments();
  const [isInTab] = useState(() => segments.some((segment) => segment === '(account)'));
  const { isScrolled, scrolling } = useScrolled();
  const tickets = useMyTickets();
  // At most 50 (the server's cap), so no paging and no virtual list.
  const { lead, earlier } = splitTickets(tickets.data ?? []);
  const hasMessages = lead !== null || earlier.length > 0;
  // Only a pull spins: the list is also asked again by itself on every visit.
  const [isPulled, setPulled] = useState(false);
  const refresh = () => {
    setPulled(true);
    void tickets.refetch().finally(() => setPulled(false));
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <ScrollView
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingBottom: isInTab ? PAGE_END + tabSpace : 32 + bottomInset,
        }}
        refreshControl={
          <RefreshControl refreshing={isPulled} onRefresh={refresh} {...refreshColors} />
        }
      >
        <ScreenHeader
          tone="properties"
          leading="back"
          title="Help and support"
          subtitle="Your questions, and our team’s answers."
          overlap={lead ? LIFT : 0}
        />
        <View style={styles.sides}>
          {uncheckedReason !== null ? (
            <SessionUnchecked />
          ) : tickets.data === undefined ? (
            tickets.error ? (
              <LoadFailed
                error={tickets.error}
                title="Couldn’t load your messages"
                onRetry={() => void tickets.refetch()}
              />
            ) : (
              <View style={styles.loading}>
                <LoadingSkeleton label="Loading your messages" variant="row" count={3} />
              </View>
            )
          ) : (
            <>
              {lead ? <Lead ticket={lead} /> : null}
              {!hasMessages ? (
                <ScreenState
                  kind="empty"
                  icon="message"
                  title="No messages yet"
                  message="Messages you send while signed in show here."
                />
              ) : null}
              {earlier.length > 0 ? (
                <View style={lead ? styles.others : styles.alone}>
                  {lead ? <SectionTitle title="Your other messages" variant="heading" /> : null}
                  <RowCard>
                    {earlier.map((ticket) => (
                      <CardLine key={ticket.ticketCode}>
                        <Row ticket={ticket} />
                      </CardLine>
                    ))}
                  </RowCard>
                </View>
              ) : null}
            </>
          )}
          <View style={styles.write}>
            <Button label="Send a new message" variant="secondary" onPress={writeToUs} />
          </View>
          <View style={styles.about}>
            <RowCard>
              <DisclosureRow
                title="About us"
                subtitle="Who we are and how to reach us"
                onPress={() => router.push('/about')}
              />
            </RowCard>
          </View>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="properties" />
    </View>
  );
}

function Lead({ ticket }: { ticket: MySupportTicket }) {
  const c = useColors();
  return (
    <OverlapCard lift={LIFT} padding={18}>
      <View style={styles.top}>
        <Badge label={STATUS_WORDS[ticket.status]} />
        <Text style={[textStyles.note, { color: c.muted }]}>{longDay(ticket.answeredAt)}</Text>
      </View>
      <Text
        style={[textStyles.titleSmall, styles.quote, { color: c.ink }]}
        numberOfLines={4}
        accessibilityRole="header"
      >
        “{ticket.message}”
      </Text>
      <Text style={[textStyles.bodySmall, styles.topic, { color: c.muted }]}>
        {ticket.category}
      </Text>
      <Button
        label={ticket.answer === null ? 'Open' : 'Read our answer'}
        onPress={() => open(ticket)}
      />
    </OverlapCard>
  );
}

function Row({ ticket }: { ticket: MySupportTicket }) {
  const c = useColors();
  const status = STATUS_WORDS[ticket.status];
  const day = formatShortDate(ticket.createdAt) ?? '';
  return (
    <Pressable
      onPress={() => open(ticket)}
      accessibilityRole="button"
      accessibilityLabel={`${status}, ${day}, ${ticket.message}, ${ticket.category}`}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.top}>
        <Badge label={status} tone={BADGE_TONES[ticket.status]} />
        <Text style={[textStyles.note, { color: c.muted }]}>{day}</Text>
      </View>
      <Text style={[textStyles.rowTitle, styles.quote, { color: c.ink }]} numberOfLines={3}>
        {ticket.message}
      </Text>
      <Text style={[textStyles.note, { color: c.muted }]}>{ticket.category}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sides: { paddingHorizontal: pageEdge },
  loading: { paddingTop: 12 },
  others: { marginTop: 32, gap: 12 },
  alone: { marginTop: 16 },
  write: { marginTop: 20 },
  about: { marginTop: 16 },
  top: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  row: { paddingVertical: 16, gap: 2 },
  pressed: { opacity: 0.75 },
  quote: { marginTop: 12 },
  topic: { marginTop: 6, marginBottom: 18 },
});
