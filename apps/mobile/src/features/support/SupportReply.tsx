import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { Badge } from '@/features/ui/Badge';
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
import { topicWords } from './topics';
import { useMyTickets } from './useMyTickets';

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
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <ScrollView
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 32 + bottomInset }}
      >
        <ScreenHeader
          leading="back"
          title={ticket ? topicWords(ticket.category) : 'Your message'}
          subtitle={ticket ? `You asked on ${longDay(ticket.createdAt)}` : undefined}
        />
        <View style={styles.sides}>
          {uncheckedReason !== null ? (
            <SessionUnchecked />
          ) : ticket ? (
            <>
              <OverlapCard>
                <Badge label={STATUS_WORDS[ticket.status]} tone={ticket.status === 'answered' ? 'good' : 'tint'} />
                <Text style={[textStyles.body, styles.asked, { color: c.ink }]} selectable>
                  {ticket.message}
                </Text>
                <FactRows facts={[{ label: 'Your reference', value: ticket.ticketCode }]} />
              </OverlapCard>
              {answer ? (
                <OverlapCard>
                  <View style={styles.from}>
                    <View style={[styles.plate, { backgroundColor: c.tint }]}>
                      <Icon name="message" color={c.ink} />
                    </View>
                    <View style={styles.fill}>
                      <Text
                        style={[textStyles.rowTitle, { color: c.ink }]}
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
              <View style={[styles.stuck, { backgroundColor: c.tint }]}>
                <View>
                  <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
                    {answer ? 'Still stuck?' : 'Anything to add?'}
                  </Text>
                  <Text style={[textStyles.bodySmall, { color: c.ink }]}>
                    Write to us again. We add the request number, so we can find this one.
                  </Text>
                </View>
                <Button
                  label="Write to us again"
                  onPress={() =>
                    router.push({
                      pathname: '/support/new',
                      params: { about: ticket.ticketCode },
                    })
                  }
                />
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
      <StatusBarCover isShown={isScrolled} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  fill: { flex: 1 },
  sides: { paddingHorizontal: pageEdge },
  loading: { paddingTop: 12 },
  asked: { marginTop: 10, marginBottom: 8 },
  from: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  plate: { width: 42, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  answer: { marginTop: 12 },
  stuck: { marginTop: 12, padding: 14, gap: 14, borderRadius: radius.card, borderCurve: 'continuous' },
});
