import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { revealErrorMessage } from '@/features/reveals/contactState';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { RefusedCard, RevealedCard, RevealLimitCard } from '@/features/reveals/RevealCards';
import type { Contact } from '@/features/reveals/useContact';
import { Icon, type IconName } from '@/features/ui/Icon';
import { radius, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { goBack } from '../DetailHero';
import { posterLine } from '../listingPage';
import type { StickyActionChoice } from '../stickyAction';
import { contactPoster, contactTitle, contactWords, ownerCard, pageKind } from './detailModel';

/**
 * Who posted it, near the end of the page: the state of their number, a way to
 * write, and Report. The number stands above them once it is revealed. It is
 * given a number only as the answer to a reveal (contact-gating rule); locked,
 * there is none to pass.
 */
export function ContactCard({
  listing,
  choice,
  contact,
  message,
  onCall,
}: {
  listing: PublicListing;
  choice: StickyActionChoice;
  contact: Contact;
  /** "Send a message", when the poster can be written to. */
  message: ReactNode;
  onCall: (phone: string) => void;
}) {
  const c = useColors();
  const poster = contactPoster(listing);
  const owner = ownerCard(listing);
  const isUnchecked = choice.kind === 'check_owner';
  const isLocked =
    isUnchecked ||
    choice.kind === 'sign_in' ||
    (choice.kind === 'reveal' && contact.state.kind !== 'quota_reached');
  const thing = { pg: 'PG', land: 'plot', commercial: 'place', rent: 'home', sale: 'home' }[
    pageKind(listing)
  ];
  return (
    <>
      <NumberState
        listing={listing}
        choice={choice}
        contact={contact}
        onCall={onCall}
        isAboveOwner={owner !== null}
      />
      <View style={[styles.card, { backgroundColor: c.page }]}>
        <View style={styles.person}>
          <View
            style={[styles.initials, { backgroundColor: c.tint }]}
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            {owner ? (
              <Text style={[textStyles.price, { color: c.ink }]}>{owner.initials}</Text>
            ) : (
              <Icon name="user" size={22} color={c.ink} />
            )}
          </View>
          <View style={styles.words}>
            <Text style={[textStyles.rowTitle, { color: c.ink }]} accessibilityRole="header">
              {owner?.name ?? `Talk to the ${poster}`}
            </Text>
            {owner ? <Text style={[textStyles.note, { color: c.muted }]}>{owner.line}</Text> : null}
          </View>
        </View>
        {isLocked ? (
          <Row icon="lock">
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>
              {isUnchecked ? 'The number is locked' : contactTitle(contact.state)}
            </Text>
            <Text style={[textStyles.note, { color: c.muted }]}>
              {isUnchecked
                ? 'We couldn’t check whether this is your own listing. Tap Try again below.'
                : contactWords(contact.state, `the ${poster}`)}
            </Text>
          </Row>
        ) : null}
        {message ? <View style={styles.message}>{message}</View> : null}
        <Row
          icon="flag"
          end={
            <ReportOrBlock
              subject={{ kind: 'listing', code: listing.listingCode }}
              onBlocked={goBack}
            />
          }
        >
          <Text
            style={[textStyles.body, { color: c.ink }]}
          >{`Something wrong with this ${thing}?`}</Text>
        </Row>
      </View>
    </>
  );
}

function Row({ icon, children, end }: { icon: IconName; children: ReactNode; end?: ReactNode }) {
  const c = useColors();
  // At large text the link beside the words leaves them too narrow to stay whole.
  const isStacked = useWindowDimensions().fontScale > stackFromScale;
  return (
    <View style={[styles.row, { borderColor: c.line }]}>
      <Icon name={icon} size={20} color={c.ink} />
      <View style={styles.words}>
        {children}
        {isStacked && end ? <View style={styles.under}>{end}</View> : null}
      </View>
      {isStacked ? null : end}
    </View>
  );
}

/** The number once it is shown, or why there is none: on the page, and in the sheet that asked. */
export function NumberState({
  listing,
  choice,
  contact,
  onCall,
  onSimilar,
  isAboveOwner = false,
}: {
  listing: PublicListing;
  choice: StickyActionChoice;
  contact: Contact;
  onCall: (phone: string) => void;
  /** In the sheet: the way to other homes, where the foot of the page is covered. */
  onSimilar?: () => void;
  /** On the page, where the poster's own card follows and names them. */
  isAboveOwner?: boolean;
}) {
  const { state, revealed } = contact;
  const find = () => {
    contact.close();
    findInAccount();
  };
  if (revealed) {
    const poster = contactPoster(listing);
    return (
      <View style={styles.state}>
        <RevealedCard
          name={isAboveOwner ? undefined : (listing.sellerName ?? `The ${poster}`)}
          line={isAboveOwner ? undefined : posterLine(listing)}
          who={`the ${poster}`}
          revealed={revealed}
          quota={state.kind === 'can_reveal' || state.kind === 'quota_reached' ? state.quota : null}
          onCall={onCall}
          onFind={find}
        />
      </View>
    );
  }
  if (choice.kind === 'similar') {
    return (
      <View style={styles.state}>
        <RefusedCard
          message={contact.error ? revealErrorMessage(contact.error) : ''}
          onLeave={contact.close}
          onSimilar={onSimilar}
        />
      </View>
    );
  }
  if (choice.kind === 'try' && state.kind === 'quota_reached') {
    return (
      <View style={styles.state}>
        <RevealLimitCard quota={state.quota} resetsAt={state.resetsAt} />
        <RevealProblem contact={contact} />
      </View>
    );
  }
  return choice.kind === 'reveal' ? <RevealProblem contact={contact} /> : null;
}

/** The list in this section's Account: a bare `/revealed` opens Materials' copy, and `push` would stack a second set of tabs. */
const findInAccount = () =>
  router.dismissTo('/(properties)/(account)/revealed', { withAnchor: true });

/** Why the last try gave no number. With the sheet up, the sheet says it. */
function RevealProblem({ contact }: { contact: Contact }) {
  const c = useColors();
  if (!contact.error || contact.isOpen) return null;
  return (
    <Text
      style={[textStyles.bodySmall, styles.problem, { color: c.danger }]}
      accessibilityRole="alert"
    >
      {revealErrorMessage(contact.error)}
    </Text>
  );
}

const styles = StyleSheet.create({
  state: { marginTop: 12 },
  card: { marginTop: 12, padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 14 },
  initials: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1 },
  under: { alignSelf: 'flex-start' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  message: { paddingBottom: 14 },
  problem: { marginTop: 12 },
});
