import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import type { RequirementResponse } from '@buybuild/contracts/types';
import { NoteCard } from '@/features/estate/NoteCard';
import { Field } from '@/features/estate/post/fields';
import { formatPhone } from '@/features/reveals/contactState';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { ApiError } from '@/lib/api';
import { useSession } from '@/lib/sessionContext';
import { radius, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { postedOn } from './requirementDisplay';
import { REPLY_MAX, isStale, shareLine } from './requirementState';
import { describeFailure, useReply } from './useRequirements';

interface Props {
  requirementId: string;
  response: RequirementResponse;
  onClose: () => void;
  /** Already answered or gone: nothing left to send here. */
  onStale: (message: string) => void;
}

/**
 * The buyer's answer to one response (board AnswerReply). It gives that person
 * the buyer's name and number, so the sheet says so, with the number, before
 * the button.
 */
export function AnswerSheet({ requirementId, response, onClose, onStale }: Props) {
  const c = useColors();
  const { user } = useSession();
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const reply = useReply(requirementId);
  useAnnounce(failure);
  const { id, responderName, responderKind, createdAt } = response;
  const close = () => {
    if (!reply.isPending) onClose();
  };

  const send = () => {
    setFailure('');
    reply.mutate(
      { responseId: id, message: message.trim() },
      {
        onSuccess: () => {
          AccessibilityInfo.announceForAccessibility('Your answer was sent.');
          onClose();
        },
        onError: (error) => {
          const text = describeFailure(error, 'Could not send your answer.');
          if (error instanceof ApiError && isStale(error)) onStale(text);
          else setFailure(text);
        },
      },
    );
  };

  return (
    <Sheet
      isVisible
      title={responderName ? `Answer ${responderName}` : 'Answer'}
      onClose={close}
      footer={
        <View style={styles.footer}>
          <Button label="Send and share my number" isLoading={reply.isPending} onPress={send} />
          <Button label="Not now" variant="secondary" onPress={close} />
        </View>
      }
    >
      <View style={styles.body}>
        <View style={[styles.card, { backgroundColor: c.page }]}>
          <Text style={[textStyles.body, { color: c.ink }]}>{response.message}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>
            {`${responderKind === 'agent' ? 'Agent or builder' : 'Owner'}, ${postedOn(createdAt)}`}
          </Text>
        </View>
        <Field
          label="Your message"
          isOptional
          multiline
          multilineHeight={80}
          maxLength={REPLY_MAX}
          value={message}
          onChangeText={setMessage}
        />
        <NoteCard
          icon="phone"
          title={`${shareLine(responderName, Boolean(user?.fullName))}${user ? `: ${formatPhone(user.phone)}` : ''}`}
          message="They can call you back. This answer goes to nobody else."
        />
        {failure ? (
          <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
            {failure}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16 },
  card: { padding: 14, gap: 6, borderRadius: radius.card, borderCurve: 'continuous' },
  footer: { gap: 10 },
});
