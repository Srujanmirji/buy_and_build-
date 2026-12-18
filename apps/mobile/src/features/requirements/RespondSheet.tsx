import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { RequirementResponseResult } from '@buybuild/contracts/types';
import { Field, Note } from '@/features/estate/post/fields';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { LISTING_CODE_MAX, MESSAGE_MAX, isStale, respondProblem } from './requirementState';
import { describeFailure, useRespond } from './useRequirements';
import { ApiError } from '@/lib/api';

interface Props {
  requirementId: string;
  title: string;
  onClose: () => void;
  onResponded: (result: RequirementResponseResult) => void;
  /** Already answered or gone: the list should be fetched again. */
  onStale: (message: string) => void;
}

/**
 * A lister's answer to one requirement: a message, and optionally one of their
 * own live listings. The buyer, not the lister, chose whether their number is
 * shared; the API returns it with the response, or null.
 */
export function RespondSheet({ requirementId, title, onClose, onResponded, onStale }: Props) {
  const c = useColors();
  const [message, setMessage] = useState('');
  const [listingCode, setListingCode] = useState('');
  const [problems, setProblems] = useState<{ message?: string; listingCode?: string }>({});
  const [failure, setFailure] = useState('');
  const respond = useRespond();

  const send = () => {
    const found = respondProblem(message, listingCode);
    setProblems(found);
    setFailure('');
    if (found.message || found.listingCode) return;
    const code = listingCode.trim();
    respond.mutate(
      { id: requirementId, body: { message: message.trim(), ...(code ? { listingCode: code } : {}) } },
      {
        onSuccess: onResponded,
        onError: (error) => {
          const text = describeFailure(error, 'Could not send your response.');
          if (error instanceof ApiError && isStale(error)) onStale(text);
          else setFailure(text);
        },
      },
    );
  };

  return (
    <Sheet
      isVisible
      title="Respond"
      onClose={() => { if (!respond.isPending) onClose(); }}
      footer={<Button label={respond.isPending ? 'Sending…' : 'Send response'} isLoading={respond.isPending} onPress={send} />}
    >
      <View style={styles.body}>
        <Text style={[textStyles.subheadline, { color: c.muted }]}>{title}</Text>
        <Field
          label="Your message"
          multiline
          maxLength={MESSAGE_MAX}
          value={message}
          onChangeText={setMessage}
          error={problems.message}
        />
        <Field
          label="One of your listings that fits (code)"
          isOptional
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={LISTING_CODE_MAX}
          value={listingCode}
          onChangeText={setListingCode}
          error={problems.listingCode}
          hint="It must be one of your own live listings."
        />
        <Note>
          Phone numbers, emails and links in your message are removed. The buyer is told someone responded and sees your name and
          message. If they chose to share their number, you see it as soon as you respond.
        </Note>
        {failure ? (
          <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert">
            {failure}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ body: { gap: 16 } });
