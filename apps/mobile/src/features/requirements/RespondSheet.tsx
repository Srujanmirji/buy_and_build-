import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { RequirementResponseResult } from '@buybuild/contracts/types';
import { BlockedNotice } from '@/features/account/BlockedNotice';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { Field } from '@/features/estate/post/fields';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { LISTING_CODE_MAX, MESSAGE_MAX, isStale, respondProblem } from './requirementState';
import { describeFailure, useRespond } from './useRequirements';
import { ApiError } from '@/lib/api';

interface Props {
  requirementId: string;
  /** What is being answered: "₹1 Cr to ₹2.5 Cr" over "Villa to buy in Hubballi". */
  price: string;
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
export function RespondSheet({ requirementId, price, title, onClose, onResponded, onStale }: Props) {
  const c = useColors();
  const [message, setMessage] = useState('');
  const [listingCode, setListingCode] = useState('');
  const [problems, setProblems] = useState<{ message?: string; listingCode?: string }>({});
  const [failure, setFailure] = useState('');
  const respond = useRespond();
  const block = useAccountBlock();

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

  if (block) {
    return (
      <Sheet isVisible title="Respond" onClose={onClose}>
        <BlockedNotice block={block} onLeave={onClose} />
      </Sheet>
    );
  }

  return (
    <Sheet
      isVisible
      title="Respond"
      onClose={() => { if (!respond.isPending) onClose(); }}
      footer={
        <View style={styles.footer}>
          <Button label={respond.isPending ? 'Sending…' : 'Send response'} isLoading={respond.isPending} onPress={send} />
          <View style={styles.report}>
            <ReportOrBlock
              subject={{ kind: 'requirement', code: requirementId }}
              about={`the post, ${title}`}
              summary={{ price, title }}
              onBlocked={onClose}
            />
          </View>
        </View>
      }
    >
      <View style={styles.body}>
        <View style={[styles.about, { backgroundColor: c.propertiesPale }]} accessible>
          <Text style={[textStyles.heading, { color: c.ink }]}>{price}</Text>
          <Text style={[textStyles.bodySmall, { color: c.ink }]}>{title}</Text>
        </View>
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
        <Text style={[textStyles.bodySmall, { color: c.ink }]}>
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

const styles = StyleSheet.create({
  // Up by 6 of the sheet's own 12, as drawn under the title.
  body: { gap: 18, marginTop: -6 },
  about: { paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.control, borderCurve: 'continuous' },
  footer: { gap: 4 },
  report: { alignSelf: 'center' },
});
