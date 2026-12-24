import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { RequirementResponseResult } from '@buybuild/contracts/types';
import { Field } from '@/features/estate/post/fields';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { LISTING_CODE_MAX, MESSAGE_MAX, isStale, respondProblem } from './requirementState';
import { describeFailure, useRespond } from './useRequirements';
import { ApiError } from '@/lib/api';

interface Props {
  requirementId: string;
  /** What is being answered: "Villa to buy in Hubballi, ₹1 Cr – ₹2.5 Cr". */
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
        <Text style={[textStyles.body, { color: c.muted }]}>{title}</Text>
        <Field
          label="Your message"
          multiline
          multilineHeight={104}
          maxLength={MESSAGE_MAX}
          value={message}
          onChangeText={setMessage}
          error={problems.message}
          hint="Phone numbers, emails and links are removed."
        />
        <Field
          label="Code of your listing that fits"
          isOptional
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={LISTING_CODE_MAX}
          value={listingCode}
          onChangeText={setListingCode}
          error={problems.listingCode}
          hint="It must be one of your own live listings."
        />
        <Text style={[textStyles.body, { color: c.inkSoft }]}>
          The buyer sees your name and message. You get their number only if they chose to share it.
        </Text>
        {failure ? (
          <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
            {failure}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

// Up by the sheet's own 8: the design's first line touches the title row.
const styles = StyleSheet.create({ body: { gap: 20, marginTop: -8 } });
