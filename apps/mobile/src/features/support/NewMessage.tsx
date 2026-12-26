import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { StyleSheet, Text, View } from 'react-native';
import { isSupportTopic, type SupportTopic } from '@buybuild/contracts/support-topics';
import { useProfile } from '@/features/account/useProfile';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { useSession } from '@/lib/sessionContext';
import { textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { AskTeamForm } from './AskTeamForm';
import { messageMaxAbout, sentWords, ticketRequest, withRequestNumber, type TeamQuestion } from './askTeam';
import { SentPage } from './SentPage';
import { openSupportTicket } from './support.client';
import { TOPICS, topicWords } from './topics';

/** What a message with no pill chosen is filed under. */
const NO_TOPIC: SupportTopic = 'General Query';
const SENT = 'We have your message';

/**
 * A new message to our team, from Help. Sent with the app's own sign-in, so it
 * and our answer stay on the account. `about` is the request a follow-up is
 * about, `topic` the pill chosen on Help.
 */
export function NewMessage() {
  const params = useLocalSearchParams<{ about?: string; topic?: string }>();
  const { about } = params;
  const { user, uncheckedReason } = useSession();
  const profile = useProfile(user?.id ?? null);
  const queryClient = useQueryClient();
  const [topic, setTopic] = useState<SupportTopic>(params.topic && isSupportTopic(params.topic) ? params.topic : NO_TOPIC);
  const send = useMutation({
    mutationFn: (question: TeamQuestion) =>
      openSupportTicket(ticketRequest(withRequestNumber(question, about), topic)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['support', 'mine'] }),
  });
  useAnnounce(send.data ? `${SENT}. Your reference is ${send.data.ticketCode}.` : '');

  // Signed out, the message would not be on any account: the route guard signs them in first.
  if (!user) {
    return uncheckedReason !== null ? <SessionUnchecked /> : null;
  }
  if (send.data) {
    const { ticketCode, createdAt } = send.data;
    const leave = () => (router.canGoBack() ? router.back() : router.replace('/support'));
    return (
      <SentPage
        title={SENT}
        message="Someone from our team will read it and write back."
        tag={topicWords(topic)}
        sent={sentWords(createdAt, new Date())}
        words={send.variables.message.trim()}
        facts={[{ label: 'Your reference', value: ticketCode }]}
        answer={{ title: 'You get an answer here', detail: 'Under Help, and by email' }}
        onLeave={leave}
      >
        <Button label="Back to help" onPress={leave} />
        <Button
          label="Add more details"
          variant="secondary"
          onPress={() => {
            router.setParams({ about: ticketCode });
            send.reset();
          }}
        />
      </SentPage>
    );
  }
  return (
    <AskTeamForm
      header={{
        tone: 'properties',
        title: 'Write to us',
        subtitle: about
          ? `About request ${about}. We add the number for you.`
          : 'Our team reads it and answers you.',
      }}
      topic={<TopicPills topic={topic} onChange={setTopic} />}
      sendLabel="Send message"
      // The form keeps what it starts with, so an email that arrives late is typed, never swapped in.
      initial={{
        name: user.fullName ?? '',
        email: profile.data?.email ?? '',
        phone: '',
        message: '',
      }}
      messageMax={messageMaxAbout(about)}
      isSending={send.isPending}
      failure={send.error?.message ?? ''}
      onSend={(question) => send.mutate(question)}
    />
  );
}

/** One pill or none: tapping the chosen one again takes it off. */
export function TopicPills({ topic, onChange }: { topic: SupportTopic; onChange: (topic: SupportTopic) => void }) {
  const c = useColors();
  return (
    <View style={styles.topics}>
      <Text style={[textStyles.labelSmall, { color: c.ink }]}>It is about</Text>
      <View style={styles.pills}>
        {TOPICS.map((each) => (
          <Chip
            key={each.topic}
            role="checkbox"
            label={each.label}
            accessibilityLabel={`It is about: ${each.label}`}
            isSelected={topic === each.topic}
            onPress={() => onChange(topic === each.topic ? NO_TOPIC : each.topic)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topics: { gap: 8 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
