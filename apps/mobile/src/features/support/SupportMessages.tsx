import { useState } from 'react';
import { router, useSegments } from 'expo-router';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { MySupportTicket } from '@buybuild/contracts/types';
import { SUPPORT_PHONE } from '@buybuild/contracts/contact-details';
import type { SupportTopic } from '@buybuild/contracts/support-topics';
import { IconRow } from '@/features/account/IconRow';
import { RowCard } from '@/features/account/RowCard';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { PullToRefresh } from '@/features/ui/PullToRefresh';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { formatShortDate } from '@/lib/dates';
import { useSession } from '@/lib/sessionContext';
import { displayMaxScale, pageEdge, radius, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { findAnswers, type HelpAnswer } from './helpAnswers';
import { longDay, splitTickets, STATUS_WORDS } from './myTickets';
import { TopicPills } from './NewMessage';
import { topicWords } from './topics';
import { useMyTickets } from './useMyTickets';

const BADGE_TONES = { open: 'tint', answered: 'good', closed: 'neutral' } as const;

const open = (ticket: MySupportTicket) => router.push(`/support/${ticket.ticketCode}`);

const call = (phone: string) =>
  void Linking.openURL(`tel:${phone.replace(/\s/g, '')}`).catch(() =>
    Alert.alert('This device cannot make calls', `Call ${phone} from a phone.`),
  );

/** Help: answers to what people ask most, a way to write to us, and the messages already sent with their answers. */
export function SupportMessages() {
  const c = useColors();
  // Its own name, so the press below knows it is not null.
  const phone = SUPPORT_PHONE;
  const { uncheckedReason } = useSession();
  const bottomInset = useBottomInset();
  const tabSpace = useTabBarSpace();
  // From Account it is in that tab's stack, under the bar; from a form or a sheet it is a page of its own.
  // Kept from the first draw: the segments are the page on top's, not this one's.
  const segments = useSegments();
  const [isInTab] = useState(() => segments.some((segment) => segment === '(account)'));
  const { isScrolled, scrolling } = useScrolled();
  const tickets = useMyTickets();
  const [search, setSearch] = useState('');
  const [topic, setTopic] = useState<SupportTopic>('General Query');
  const answers = findAnswers(search, MATERIALS_ORDERING);
  // At most 50 (the server's cap), so no paging and no virtual list.
  const { lead, earlier } = splitTickets(tickets.data ?? []);

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <ScrollView
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingBottom: isInTab ? PAGE_END + tabSpace : 32 + bottomInset,
        }}
        refreshControl={
          <PullToRefresh onRefresh={() => tickets.refetch()} />
        }
      >
        <ScreenHeader leading="back" title="Help">
          <Text style={[textStyles.title, { color: c.onHeader }]} accessibilityRole="header" maxFontSizeMultiplier={displayMaxScale}>
            What do you need help with?
          </Text>
          <SearchPill placeholder="Type your question" value={search} onChangeText={setSearch} maxLength={80} />
        </ScreenHeader>
        <View style={styles.sides}>
          {/* A new answer from our team comes before everything else. */}
          {lead ? <Lead ticket={lead} /> : null}

          <View style={styles.section}>
            <SectionTitle title="Asked most often" />
            <RowCard>
              {answers.length > 0 ? (
                answers.map((each) => <Answer key={each.question} {...each} />)
              ) : (
                <Text style={[textStyles.body, styles.none, { color: c.muted }]} accessibilityLiveRegion="polite">
                  We have no ready answer for that. Write to us and we will answer you.
                </Text>
              )}
            </RowCard>
          </View>

          <View style={styles.section}>
            <SectionTitle title="Write to us" />
            <View style={[styles.write, { backgroundColor: c.page }]}>
              <TopicPills topic={topic} onChange={setTopic} />
              <Button
                label="Write a message"
                onPress={() => router.push({ pathname: '/support/new', params: { topic } })}
              />
              <Text style={[textStyles.note, styles.centre, { color: c.muted }]}>We answer in the app and by email.</Text>
            </View>
          </View>

          <View style={styles.section}>
            <SectionTitle title="Asked before" />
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
                <LoadingSkeleton label="Loading your messages" variant="row" count={3} />
              )
            ) : (
              <RowCard>
                {earlier.map((ticket) => (
                  <Row key={ticket.ticketCode} ticket={ticket} />
                ))}
                {earlier.length === 0 ? (
                  <IconRow
                    icon="message"
                    title={lead ? 'No other messages' : 'No messages yet'}
                    detail="Messages you send while signed in show here"
                  />
                ) : null}
              </RowCard>
            )}
          </View>

          <View style={styles.section}>
            <RowCard>
              {phone ? (
                <IconRow icon="phone" title="Call us" detail={phone} onPress={() => call(phone)} />
              ) : null}
              <IconRow
                icon="document"
                title="About us"
                detail="Who we are and how to reach us"
                onPress={() => router.push('/about')}
              />
            </RowCard>
          </View>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
    </View>
  );
}

/** A question that opens to its answer in place. */
function Answer({ icon, question, answer }: HelpAnswer) {
  const c = useColors();
  const [isOpen, setOpen] = useState(false);
  return (
    <View>
      <Pressable
        onPress={() => setOpen(!isOpen)}
        accessibilityRole="button"
        accessibilityLabel={question}
        accessibilityState={{ expanded: isOpen }}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <IconRow icon={icon} title={question}>
          <View style={isOpen && styles.turned}>
            <Icon name="chevronDown" size={18} color={c.muted} />
          </View>
        </IconRow>
      </Pressable>
      {isOpen ? (
        <Text style={[textStyles.body, styles.answer, { color: c.ink }]} selectable>
          {answer}
        </Text>
      ) : null}
    </View>
  );
}

function Lead({ ticket }: { ticket: MySupportTicket }) {
  const c = useColors();
  return (
    <OverlapCard>
      <View style={styles.top}>
        <Badge label={STATUS_WORDS[ticket.status]} tone="good" />
        <Text style={[textStyles.note, { color: c.muted }]}>{longDay(ticket.answeredAt)}</Text>
      </View>
      <Text style={[textStyles.heading, styles.quote, { color: c.ink }]} numberOfLines={4} accessibilityRole="header">
        “{ticket.message}”
      </Text>
      <Text style={[textStyles.note, styles.topic, { color: c.muted }]}>{topicWords(ticket.category)}</Text>
      <Button label={ticket.answer === null ? 'Open' : 'Read our answer'} onPress={() => open(ticket)} />
    </OverlapCard>
  );
}

function Row({ ticket }: { ticket: MySupportTicket }) {
  const c = useColors();
  const status = STATUS_WORDS[ticket.status];
  const day = formatShortDate(ticket.createdAt) ?? '';
  const topic = topicWords(ticket.category);
  return (
    <Pressable
      onPress={() => open(ticket)}
      accessibilityRole="button"
      accessibilityLabel={`${status}, ${day}, ${ticket.message}, ${topic}`}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.top}>
        <Badge label={status} tone={BADGE_TONES[ticket.status]} />
        <Text style={[textStyles.note, { color: c.muted }]}>{day}</Text>
      </View>
      <Text style={[textStyles.rowTitle, { color: c.ink }]} numberOfLines={3}>
        {ticket.message}
      </Text>
      <Text style={[textStyles.note, { color: c.muted }]}>{topic}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sides: { paddingHorizontal: pageEdge },
  section: { marginTop: 20, gap: 10 },
  none: { paddingVertical: 14 },
  answer: { paddingLeft: 54, paddingRight: 8, paddingBottom: 14 },
  turned: { transform: [{ rotate: '180deg' }] },
  write: { padding: 14, gap: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  centre: { textAlign: 'center' },
  top: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  row: { paddingVertical: 12, gap: 4 },
  pressed: { opacity: 0.6 },
  quote: { marginTop: 10 },
  topic: { marginTop: 4, marginBottom: 14 },
});
