import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { revealErrorMessage } from '@/features/reveals/contactState';
import { RefusedCard, RevealedCard, RevealLimitCard, SignInPanel } from '@/features/reveals/RevealCards';
import type { Contact } from '@/features/reveals/useContact';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { posterLine } from '../listingPage';
import type { StickyActionChoice } from '../stickyAction';
import { contactPoster, contactWords, lockedCard, pageKind, statusLabel } from './detailModel';

/**
 * Who to talk to: the tinted card under the figures, or signed out the house
 * above them, then the number once it is revealed. It is given a number only as
 * the answer to a reveal (contact-gating rule); locked, there is none to pass.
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
  const { state, revealed } = contact;
  const poster = contactPoster(listing);
  if (revealed) {
    return (
      <RevealedCard
        name={listing.sellerName ?? `The ${poster}`}
        line={posterLine(listing)}
        who={`the ${poster}`}
        revealed={revealed}
        quota={state.kind === 'can_reveal' || state.kind === 'quota_reached' ? state.quota : null}
        onCall={onCall}
        onFind={findInAccount}
      />
    );
  }
  if (choice.kind === 'sign_in') {
    const kind = pageKind(listing);
    return <SignInPanel poster={poster} place={kind === 'land' || kind === 'commercial' ? 'page' : 'home'} onPress={contact.open} />;
  }
  if (choice.kind === 'search') {
    return (
      <Card>
        <Title>{statusLabel(listing)}</Title>
        <Text style={[textStyles.bodySmall, styles.close, { color: c.ink }]}>{`The ${poster} marked it no longer available.`}</Text>
        <View style={styles.action}>
          <Button label={choice.label} onPress={onSearch} />
        </View>
      </Card>
    );
  }
  if (choice.kind === 'similar') {
    return <RefusedCard message={contact.error ? revealErrorMessage(contact.error) : ''} />;
  }
  if (state.kind === 'quota_reached') {
    return (
      <View>
        <RevealLimitCard quota={state.quota} resetsAt={state.resetsAt} />
        <RevealProblem contact={contact} />
      </View>
    );
  }
  return <Locked listing={listing} contact={contact} />;
}

/** The list in this section's Account: a bare `/revealed` opens Materials' copy, and `push` would stack a second set of tabs. */
const findInAccount = () => router.dismissTo('/(properties)/(account)/revealed', { withAnchor: true });

/** Before a reveal: the poster's name and initials (a sale is drawn without them), never a number. */
function Locked({ listing, contact }: { listing: PublicListing; contact: Contact }) {
  const c = useColors();
  const owner = lockedCard(listing, false);
  const poster = contactPoster(listing);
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
        <Title>{`Talk to the ${poster}`}</Title>
      )}
      <Text style={[textStyles.bodySmall, owner ? styles.afterPerson : styles.afterTitle, { color: c.ink }]}>
        {contactWords(contact.state, `the ${poster}`)}
      </Text>
      <RevealProblem contact={contact} />
    </Card>
  );
}

/** Why the last try gave no number. With the sheet up, the sheet says it. */
function RevealProblem({ contact }: { contact: Contact }) {
  const c = useColors();
  if (!contact.error || contact.isOpen) return null;
  return (
    <Text style={[textStyles.bodySmall, styles.problem, { color: c.danger }]} accessibilityRole="alert">
      {revealErrorMessage(contact.error)}
    </Text>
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
  problem: { marginTop: 12 },
  action: { marginTop: 16 },
});
