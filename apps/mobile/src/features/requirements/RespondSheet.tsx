import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { scrubContactDetails } from '@buybuild/contracts/contact-details';
import type { BuyerRequirementForSeller, Listing, RequirementResponseResult } from '@buybuild/contracts/types';
import { BlockedNotice } from '@/features/account/BlockedNotice';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { ownListingName, ownListingPrice } from '@/features/estate/myListings';
import { NoteCard } from '@/features/estate/NoteCard';
import { Field } from '@/features/estate/post/fields';
import { useMyListings } from '@/features/estate/useListings';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import { useSession } from '@/lib/sessionContext';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { ReportPost } from './BoardCard';
import { leadKind } from './kindArt';
import { ListingPicker } from './ListingPicker';
import { pickedListing } from './pickListing';
import { priceLine, requirementTitle } from './requirementDisplay';
import { RequirementThumb } from './RequirementPicture';
import { MESSAGE_MAX, isStale, respondProblem } from './requirementState';
import { describeFailure, useRespond } from './useRequirements';
import { ApiError } from '@/lib/api';

interface Props {
  requirement: BuyerRequirementForSeller;
  onClose: () => void;
  /** The API's answer, and what was sent with it. */
  onResponded: (result: RequirementResponseResult, message: string, listing?: Listing) => void;
  /** Already answered or gone: the list should be fetched again. */
  onStale: (message: string) => void;
}

/**
 * A lister's answer to one requirement: a message, and optionally one of their
 * own live listings. The buyer, not the lister, chose whether their number is
 * shared; the API returns it with the response, or null.
 */
export function RespondSheet({ requirement, onClose, onResponded, onStale }: Props) {
  const { id: requirementId } = requirement;
  const price = priceLine(requirement);
  const title = requirementTitle(requirement);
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
  const chosen = picked ? `${ownListingPrice(picked)}, ${ownListingName(picked)}` : 'Choose a listing';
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
        // As the server saves it, so "What you sent" shows what the buyer gets.
        onSuccess: (result) => onResponded(result, scrubContactDetails(message.trim()), picked),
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
      title={isPicking ? 'Which listing fits?' : 'Respond to this buyer'}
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
              <ReportPost requirement={requirement} onBlocked={onClose} />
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
          <View style={[styles.about, { backgroundColor: c.page }]} accessible>
            <RequirementThumb kind={leadKind(requirement.propertyTypes)} />
            <View style={styles.words}>
              <Text style={[textStyles.price, { color: c.ink }]}>{price}</Text>
              <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
              {requirement.localities.length > 0 ? (
                <Text style={[textStyles.note, { color: c.muted }]}>{requirement.localities.join(', ')}</Text>
              ) : null}
            </View>
          </View>
          <Field
            label="Your message"
            multiline
            multilineHeight={104}
            maxLength={MESSAGE_MAX}
            value={message}
            onChangeText={setMessage}
            error={problem}
            hint={`${message.length} of ${MESSAGE_MAX} letters. Phone numbers, emails and links are taken out.`}
          />
          <View style={styles.field}>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>Your listing, if one fits</Text>
            <Pressable
              onPress={() => setMarked(picked?.listingCode ?? null)}
              accessibilityRole="button"
              accessibilityLabel={`Your listing, optional: ${chosen}`}
              style={({ pressed }) => [
                styles.box,
                { backgroundColor: c.page, borderColor: c.controlLine },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[textStyles.input, styles.words, { color: picked ? c.ink : c.muted }]}>{chosen}</Text>
              <Icon name="home" size={20} color={c.ink} />
            </Pressable>
            <Text style={[textStyles.caption, { color: c.muted }]}>It must be your own and live now.</Text>
          </View>
          <NoteCard
            icon="eye"
            title="Your name goes with the message"
            message="Their number comes only if they share it."
          />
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
  body: { gap: 16 },
  about: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  words: { flex: 1 },
  field: { gap: 8 },
  box: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  pressed: { opacity: 0.75 },
  footer: { gap: 4 },
  report: { alignSelf: 'center' },
});
