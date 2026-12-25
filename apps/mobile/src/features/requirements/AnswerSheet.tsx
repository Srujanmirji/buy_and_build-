import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import type { RequirementResponse } from '@buybuild/contracts/types';
import { Field } from '@/features/estate/post/fields';
import { formatPhone } from '@/features/reveals/contactState';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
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
          <Button label="Not now" variant="quiet" onPress={close} />
        </View>
      }
    >
      <View style={styles.body}>
        <View style={[styles.quote, { backgroundColor: c.propertiesPale }]}>
          <Text style={[textStyles.body, { color: c.ink }]}>{`“${response.message}”`}</Text>
          <Text style={[textStyles.note, { color: c.ink }]}>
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
        <View style={[styles.shared, { borderColor: c.ink }]} accessible>
          <View style={[styles.tile, { backgroundColor: c.properties }]}>
            <Icon name="phone" size={22} color={c.ink} />
          </View>
          <View style={styles.words}>
            <Text style={[textStyles.bodySmall, { color: c.ink }]}>
              {shareLine(responderName, Boolean(user?.fullName))}
            </Text>
            {user ? (
              <Text style={[textStyles.heading, { color: c.ink }]}>{formatPhone(user.phone)}</Text>
            ) : null}
          </View>
        </View>
        <Text style={[textStyles.bodySmall, { color: c.ink }]}>
          They can call you back. This answer goes to nobody else.
        </Text>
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
  // Up by 6 of the sheet's own 12, as drawn under the title.
  body: { gap: 16, marginTop: -6 },
  quote: {
    padding: 14,
    gap: 6,
    borderRadius: radius.card,
    borderTopLeftRadius: 4,
    borderCurve: 'continuous',
  },
  shared: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1.5,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
  },
  tile: {
    width: 48,
    height: 48,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1 },
  footer: { gap: 10 },
});
