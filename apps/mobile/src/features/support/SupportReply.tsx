import { useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { MySupportTicket } from '@buybuild/contracts/types';
import { OPENS_IN_BROWSER, openSitePage } from '@/features/account/legalLinks';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { Button } from '@/features/ui/Button';
import { FactRows } from '@/features/ui/FactRows';
import { Icon } from '@/features/ui/Icon';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { answerWords, longDay, STATUS_WORDS } from './myTickets';
import { useMyTickets } from './useMyTickets';

/** How far the answer stands up over the header. */
const LIFT = 40;
/** A longer message is read as a paragraph, not as a headline. */
const HEADLINE_MAX = 120;

/** One message and our answer to it. Both are free text, shown as plain text. */
export function SupportReply() {
  const c = useColors();
  const { code } = useLocalSearchParams<{ code: string }>();
  const { uncheckedReason } = useSession();
  const bottomInset = useBottomInset();
  const { isScrolled, scrolling } = useScrolled();
  const tickets = useMyTickets();
  const ticket = tickets.data?.find((each) => each.ticketCode === code);
  const answer = ticket ? answerWords(ticket) : null;

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <ScrollView
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 32 + bottomInset }}
      >
        <ScreenHeader
          tone="properties"
          leading="back"
          right={
            <Text style={[textStyles.label, styles.fill, { color: c.ink }]}>
              {ticket?.category ?? 'Your message'}
            </Text>
          }
          overlap={answer ? LIFT : 0}
        >
          {ticket ? <Question ticket={ticket} /> : null}
        </ScreenHeader>
        <View style={styles.sides}>
          {uncheckedReason !== null ? (
            <SessionUnchecked />
          ) : ticket ? (
            <>
              {answer ? (
                <OverlapCard lift={LIFT} padding={20}>
                  <View style={styles.from}>
                    <View style={[styles.plate, { backgroundColor: c.properties }]}>
                      <Icon name="message" size={28} color={c.ink} />
                    </View>
                    <View style={styles.fill}>
                      <Text
                        style={[textStyles.titleSmall, { color: c.ink }]}
                        accessibilityRole="header"
                      >
                        Our answer
                      </Text>
                      <Text style={[textStyles.note, { color: c.muted }]}>
                        {longDay(ticket.answeredAt)}
                      </Text>
                    </View>
                  </View>
                  <Text style={[textStyles.body, styles.answer, { color: c.ink }]} selectable>
                    {answer}
                  </Text>
                </OverlapCard>
              ) : null}
              <FactRows
                facts={[
                  { label: 'Request', value: ticket.ticketCode },
                  { label: 'Status', value: STATUS_WORDS[ticket.status] },
                ]}
              />
              <View style={[styles.stuck, { backgroundColor: c.surface }]}>
                <View>
                  <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
                    {answer ? 'Still stuck?' : 'Anything to add?'}
                  </Text>
                  <Text style={[textStyles.bodySmall, { color: c.ink }]}>
                    Write to us again and quote the request number, so we can find this one.
                  </Text>
                </View>
                <Button
                  label="Write to us again"
                  icon="external"
                  onPress={() => openSitePage('/support')}
                />
                <Text style={[textStyles.note, styles.centre, { color: c.ink }]}>
                  {OPENS_IN_BROWSER.replace('Opens', 'Opens the help form')}.
                </Text>
              </View>
            </>
          ) : tickets.error ? (
            <LoadFailed
              error={tickets.error}
              title="Couldn’t load your message"
              onRetry={() => void tickets.refetch()}
            />
          ) : tickets.isFetching || tickets.data === undefined ? (
            <View style={styles.loading}>
              <LoadingSkeleton label="Loading your message" variant="row" count={2} />
            </View>
          ) : (
            <ScreenState
              kind="empty"
              icon="message"
              title="This message is not here"
              message="It is not among the messages on this account."
            />
          )}
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="properties" />
    </View>
  );
}

function Question({ ticket }: { ticket: MySupportTicket }) {
  const c = useColors();
  const isShort = ticket.message.length <= HEADLINE_MAX;
  return (
    <View style={styles.question}>
      <Text style={[textStyles.bodySmall, { color: c.ink }]}>
        You asked on {longDay(ticket.createdAt)}
      </Text>
      <Text
        style={[isShort ? textStyles.title : textStyles.body, { color: c.ink }]}
        accessibilityRole="header"
        selectable
      >
        “{ticket.message}”
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  fill: { flex: 1 },
  sides: { paddingHorizontal: pageEdge, gap: 16 },
  loading: { paddingTop: 12 },
  question: { gap: 6 },
  from: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  plate: {
    width: 56,
    height: 56,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  answer: { marginTop: 18 },
  stuck: { padding: 18, gap: 16, borderRadius: radius.card, borderCurve: 'continuous' },
  centre: { textAlign: 'center' },
});
