import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import type { RequirementResponseResult } from '@buybuild/contracts/types';
import { BlockedNotice } from '@/features/account/BlockedNotice';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { ownListingName, ownListingPrice } from '@/features/estate/myListings';
import { Field } from '@/features/estate/post/fields';
import { useMyListings } from '@/features/estate/useListings';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { Button } from '@/features/ui/Button';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { Sheet } from '@/features/ui/Sheet';
import { useSession } from '@/lib/sessionContext';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { ListingPicker } from './ListingPicker';
import { pickedListing } from './pickListing';
import { MESSAGE_MAX, isStale, respondProblem } from './requirementState';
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
  const [listingCode, setListingCode] = useState<string | null>(null);
  /** While choosing: what is marked, not yet used. Undefined is the message step. */
  const [marked, setMarked] = useState<string | null | undefined>(undefined);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const [failure, setFailure] = useState('');
  useAnnounce(failure);
  const respond = useRespond();
  const { user } = useSession();
  const listings = useMyListings(user?.id ?? null);
  const queryClient = useQueryClient();
  const picked = pickedListing(listings.data ?? [], listingCode);
  const isPicking = marked !== undefined;
  const backToMessage = () => setMarked(undefined);
  const block = useAccountBlock();

  const send = () => {
    const code = picked?.listingCode;
    const found = respondProblem(message, code ?? '');
    setProblem(found.message);
    setFailure('');
    if (found.message) return;
    respond.mutate(
      { id: requirementId, body: { message: message.trim(), ...(code ? { listingCode: code } : {}) } },
      {
        onSuccess: onResponded,
        onError: (error) => {
          const text = describeFailure(error, 'Could not send your response.');
          if (error instanceof ApiError && isStale(error)) return onStale(text);
          // Paused or taken down since the list was read: forget it and read again.
          if (error instanceof ApiError && error.code === 'LISTING_NOT_YOURS') {
            setListingCode(null);
            void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
          }
          setFailure(text);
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
      title={isPicking ? 'Which listing fits?' : 'Respond'}
      // Closing the list of listings goes back to the message, which keeps its words.
      onClose={() => {
        if (isPicking) backToMessage();
        else if (!respond.isPending) onClose();
      }}
      onBack={isPicking ? backToMessage : undefined}
      footer={
        isPicking ? (
          <Button
            label={marked ? 'Use this listing' : 'Continue without a listing'}
            onPress={() => {
              setListingCode(marked ?? null);
              backToMessage();
            }}
          />
        ) : (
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
        )
      }
    >
      {isPicking ? (
        <View style={styles.body}>
          <Text style={[textStyles.body, { color: c.ink }]}>{`${title}, ${price}.`}</Text>
          <ListingPicker listings={listings} selected={marked} onSelect={setMarked} />
        </View>
      ) : (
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
            error={problem}
            hint="Phone numbers, emails and links are removed."
          />
          <View style={[styles.listing, { borderColor: c.controlLine }]}>
            <DisclosureRow
              title="Your listing (optional)"
              subtitle={picked ? `${ownListingPrice(picked)}, ${ownListingName(picked)}` : 'No listing'}
              onPress={() => setMarked(picked?.listingCode ?? null)}
            />
          </View>
          <Text style={[textStyles.bodySmall, { color: c.ink }]}>
            The buyer sees your name and message. You get their number only if they chose to share it.
          </Text>
          {failure ? (
            <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
              {failure}
            </Text>
          ) : null}
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // Up by 6 of the sheet's own 12, as drawn under the title.
  body: { gap: 18, marginTop: -6 },
  listing: { borderWidth: 1.5, borderRadius: radius.control, borderCurve: 'continuous', paddingHorizontal: 14 },
  about: { paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.control, borderCurve: 'continuous' },
  footer: { gap: 4 },
  report: { alignSelf: 'center' },
});
