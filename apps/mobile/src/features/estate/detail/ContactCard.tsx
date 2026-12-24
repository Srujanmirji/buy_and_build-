import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { formatPhone, formatPhoneShort, revealedNote, revealErrorMessage } from '@/features/reveals/contactState';
import type { Contact } from '@/features/reveals/useContact';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { posterLine } from '../listingPage';
import type { StickyActionChoice } from '../stickyAction';
import { contactWords, lockedCard, statusLabel } from './detailModel';

/**
 * The tinted card under the figures: who to talk to, then their number once it
 * is revealed. It is given a number only as the answer to a reveal
 * (contact-gating rule); locked, there is none to pass.
 */
export function ContactCard({
  listing,
  choice,
  contact,
  isOwn,
  onSearch,
  onCall,
}: {
  listing: PublicListing;
  choice: StickyActionChoice;
  contact: Contact;
  isOwn: boolean;
  onSearch: () => void;
  onCall: (phone: string) => void;
}) {
  const c = useColors();
  if (isOwn) return <OwnNotice />;
  if (contact.revealed) return <Revealed listing={listing} revealed={contact.revealed} onCall={onCall} />;
  if (choice.kind === 'search') {
    return (
      <Card>
        <Title>{statusLabel(listing)}</Title>
        <Text style={[textStyles.bodySmall, styles.close, { color: c.ink }]}>The owner marked it no longer available.</Text>
        <View style={styles.action}>
          <Button label={choice.label} onPress={onSearch} />
        </View>
      </Card>
    );
  }
  if (choice.kind === 'similar') {
    return (
      <Card>
        <View style={[styles.plate, { backgroundColor: c.ink }]}>
          <Icon name="phoneOff" size={30} color={c.onInk} />
        </View>
        <Text style={[textStyles.heading, styles.refusal, { color: c.ink }]} accessibilityRole="alert">
          {contact.error ? revealErrorMessage(contact.error) : null}
        </Text>
      </Card>
    );
  }
  return <Locked listing={listing} contact={contact} />;
}

/** Before a reveal: the poster's name and initials (a sale is drawn without them), never a number. */
function Locked({ listing, contact }: { listing: PublicListing; contact: Contact }) {
  const c = useColors();
  const owner = lockedCard(listing, { isOwn: false, isRevealed: false, isRefused: false });
  return (
    <Card>
      {owner ? (
        <View style={styles.person}>
          <View style={[styles.initials, { backgroundColor: c.ink }]} accessibilityElementsHidden importantForAccessibility="no">
            <Text style={[textStyles.heading, { color: c.onInk }]}>{owner.initials}</Text>
          </View>
          <View style={styles.words}>
            <Title>{owner.name}</Title>
            <Text style={[textStyles.note, { color: c.ink }]}>{owner.line}</Text>
          </View>
        </View>
      ) : (
        <Title>{`Talk to the ${listing.listedBy ?? 'owner'}`}</Title>
      )}
      <Text style={[textStyles.bodySmall, owner ? styles.afterPerson : styles.afterTitle, { color: c.ink }]}>
        {contactWords(contact.state)}
      </Text>
      {/* With the sheet up, the sheet says it. */}
      {contact.error && !contact.isOpen ? (
        <Text style={[textStyles.bodySmall, styles.afterTitle, { color: c.danger }]} accessibilityRole="alert">
          {revealErrorMessage(contact.error)}
        </Text>
      ) : null}
    </Card>
  );
}

function Revealed({
  listing,
  revealed,
  onCall,
}: {
  listing: PublicListing;
  revealed: NonNullable<Contact['revealed']>;
  onCall: (phone: string) => void;
}) {
  const c = useColors();
  const second = revealed.secondaryPhone;
  return (
    <Card>
      <Title>{listing.sellerName ?? 'The owner'}</Title>
      <Text style={[textStyles.note, { color: c.ink }]}>{posterLine(listing)}</Text>
      <Text
        style={[textStyles.pageTitle, styles.number, { color: c.ink }]}
        selectable
        numberOfLines={1}
        adjustsFontSizeToFit
        accessibilityLabel={`Phone number ${formatPhone(revealed.phone)}`}
      >
        {formatPhoneShort(revealed.phone)}
      </Text>
      <Text style={[textStyles.bodySmall, { color: c.ink }]}>{revealedNote(revealed, 'the owner')}</Text>
      {/* A listing's second number comes only with the first. */}
      {second ? (
        <View style={styles.action}>
          <Button label={`Also ${formatPhone(second)}`} variant="secondary" onPress={() => onCall(second)} />
        </View>
      ) : null}
    </Card>
  );
}

function OwnNotice() {
  const c = useColors();
  return (
    <Card>
      <View style={styles.own}>
        <View style={[styles.plate, { backgroundColor: c.page }]}>
          <Icon name="eye" size={30} color={c.ink} />
        </View>
        <View style={styles.words}>
          <Text style={[textStyles.titleSmall, { color: c.ink }]} accessibilityRole="header">
            This is your listing, as buyers see it
          </Text>
          <Text style={[textStyles.bodySmall, styles.afterTitle, { color: c.ink }]}>They reveal your number from here.</Text>
        </View>
      </View>
    </Card>
  );
}

function Card({ children }: { children: ReactNode }) {
  const c = useColors();
  return <View style={[styles.card, { backgroundColor: c.propertiesPale }]}>{children}</View>;
}

function Title({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18, borderRadius: radius.card, borderCurve: 'continuous' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  initials: { width: 52, height: 52, borderRadius: radius.tile, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  plate: { width: 56, height: 56, borderRadius: radius.tile, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  own: { flexDirection: 'row', gap: 16 },
  words: { flex: 1 },
  afterPerson: { marginTop: 14 },
  afterTitle: { marginTop: 6 },
  close: { marginTop: 4 },
  refusal: { marginTop: 18 },
  number: { marginVertical: 12 },
  action: { marginTop: 16 },
});
