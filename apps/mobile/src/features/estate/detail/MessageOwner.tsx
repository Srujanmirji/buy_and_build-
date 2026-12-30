import { StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { EnquirySheet, type Enquiry } from '@/features/reveals/EnquirySheet';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { radius, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { priceParts } from '../listingDisplay';
import { contactPoster, pageTitle } from './detailModel';
import { messageWords } from './messageRules';

/**
 * "Send a message" about a home: the sheet, and what it says once sent. The
 * answer carries nothing of the owner's. The page holds the `enquiry`, so the
 * words survive the button moving when the buyer signs in.
 */
export function MessageOwnerSheet({
  enquiry,
  listing,
  photo,
  onSimilar,
}: {
  enquiry: Enquiry;
  listing: PublicListing;
  photo: string | null;
  onSimilar: () => void;
}) {
  const c = useColors();
  const { amount, per } = priceParts(listing);
  const home = pageTitle(listing);
  const words = messageWords(contactPoster(listing), home);

  return (
    <EnquirySheet
      enquiry={enquiry}
      title={words.title}
      sentTitle="Message sent"
      photo={photo}
      about={
        <>
          <Text style={[textStyles.price, { color: c.ink }]}>
            {per ? `${amount} ${per}` : amount}
          </Text>
          <Text style={[textStyles.note, { color: c.ink }]}>{home}</Text>
        </>
      }
      fieldLabel="Your message"
      sendLabel="Send message"
      sharing={words.sharing}
      sent={
        <Sent
          message={enquiry.sentMessage}
          photo={photo}
          title={words.sentTitle}
          words={words.sentWords}
          onClose={enquiry.close}
          onSimilar={() => {
            enquiry.close();
            onSimilar();
          }}
        />
      }
    />
  );
}

/** What went, over the home's photo, then who has it. */
function Sent({
  message,
  photo,
  title,
  words,
  onClose,
  onSimilar,
}: {
  message: string;
  photo: string | null;
  title: string;
  words: string;
  onClose: () => void;
  onSimilar: () => void;
}) {
  const c = useColors();
  useAnnounce(`${title}. ${words}`);
  return (
    <View style={styles.sent}>
      <View style={[styles.panel, { backgroundColor: c.tint }]}>
        <View style={[styles.bubble, { backgroundColor: c.board }]}>
          <Text style={[textStyles.heading, { color: c.onBoard }]} numberOfLines={4}>
            “{message}”
          </Text>
          <View style={styles.when}>
            <Icon name="check" size={18} color={c.onBoard} />
            <Text style={[textStyles.note, { color: c.onBoard }]}>Sent just now</Text>
          </View>
        </View>
        {photo ? (
          <View style={styles.photo}>
            <Photo source={photo} fallbackIcon="floors" iconSize={32} />
          </View>
        ) : null}
      </View>
      <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[textStyles.body, { color: c.ink }]}>{words}</Text>
      <View style={styles.actions}>
        <Button label="Done" onPress={onClose} />
        <Button label="See similar homes" variant="secondary" onPress={onSimilar} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sent: { gap: 8 },
  panel: {
    padding: 14,
    gap: 12,
    marginBottom: 8,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  bubble: {
    alignSelf: 'flex-start',
    padding: 16,
    gap: 6,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  when: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  photo: { height: 150, borderRadius: radius.control, overflow: 'hidden' },
  actions: { marginTop: 14, gap: 10 },
});
