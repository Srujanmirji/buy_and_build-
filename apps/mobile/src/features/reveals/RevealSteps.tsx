import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { BlockedNotice } from '@/features/account/BlockedNotice';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { IconRow } from '@/features/estate/IconRow';
import { NoteCard } from '@/features/estate/NoteCard';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { SectionTitle } from '@/features/ui/SectionTitle';
import type { SectionTone } from '@/features/ui/tone';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { IconLine, InfoRow } from './CardParts';
import { inlineNote, revealErrorMessage } from './contactState';
import { RevealLimitCard, RevealMeter } from './RevealCards';
import type { Contact } from './useContact';

/**
 * Inside the contact sheet, before the number: signed out, it asks for sign-in;
 * then it says, before the tap, that the owner gets the buyer's name and number
 * (the API's consent rule), and what it costs. Also none left, and an allowance
 * that could not be checked.
 */
export function RevealSteps({
  contact,
  who,
  tone,
  card,
  isSignInPinned = false,
}: {
  contact: Contact;
  who: string;
  tone?: SectionTone;
  /** A business's or builder's sheet: who gets what, drawn first, with the phone on the button. */
  card?: ReactNode;
  /** The sheet draws `SignInButtons` as its footer, so large text cannot push them out of sight. */
  isSignInPinned?: boolean;
}) {
  const c = useColors();
  const { state, error, isRevealing, isRetrying, reveal, close, retry } = contact;
  const problem = error ? revealErrorMessage(error) : '';
  useAnnounce(problem);
  const block = useAccountBlock();
  // Said above every button that can share them.
  const consent = (
    <NoteCard
      icon="people"
      title="They can see you too"
      message={`Revealing shares your name and number with ${who}, so they can call you back.`}
    />
  );
  const notNow = <Button label="Not now" variant="secondary" onPress={close} />;

  // The server would refuse the reveal, a number seen before included.
  if (block) return <BlockedNotice block={block} onLeave={close} />;

  return (
    <View style={styles.block}>
      {state.kind === 'signed_out' ? (
        <SignInStep who={who} isHome={tone === undefined || tone === 'properties'} />
      ) : (
        card
      )}
      {state.kind === 'signed_out' ? (
        isSignInPinned ? null : (
          <SignInButtons contact={contact} />
        )
      ) : state.kind === 'can_reveal' ? (
        <>
          <View style={[styles.card, { backgroundColor: c.page }]}>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>
              {state.isFree
                ? 'You revealed this before, so it is free.'
                : `This uses 1 of your ${state.remaining} free ${state.remaining === 1 ? 'reveal' : 'reveals'} left this month.`}
            </Text>
            {state.isFree ? null : (
              <RevealMeter remaining={state.remaining} quota={state.quota} tone={tone} isSpending />
            )}
          </View>
          {state.isFree ? null : consent}
          {/* Busy in flight: a second tap on a slow connection is a second request. */}
          <Button
            // One seen before is only shown again.
            label={state.isFree ? 'Show number' : 'Reveal number'}
            icon={card ? 'phone' : undefined}
            isLoading={isRevealing}
            onPress={reveal}
          />
          {notNow}
        </>
      ) : state.kind === 'quota_reached' ? (
        <>
          <RevealLimitCard quota={state.quota} resetsAt={state.resetsAt} tone={tone} />
          <Meanwhile tone={tone} onLeave={close} />
          {consent}
          <Button label="Try this number" isLoading={isRevealing} onPress={reveal} />
          {notNow}
        </>
      ) : state.kind === 'unavailable' ? (
        <>
          <Text style={[textStyles.body, { color: c.ink }]}>{inlineNote(state, who, false)}</Text>
          <Button label="Try again" isLoading={isRetrying} onPress={retry} />
        </>
      ) : (
        // A second try after a failed first one goes back to loading: the sheet stays filled.
        <>
          <Text style={[textStyles.body, { color: c.ink }]}>Checking your free reveals…</Text>
          <Button label="Try again" isLoading onPress={retry} />
        </>
      )}

      {/* The server's own words: "no longer available", "used all five". */}
      {problem ? (
        <Text
          style={[textStyles.body, { color: c.danger }]}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          {problem}
        </Text>
      ) : null}
    </View>
  );
}

export function SignInButtons({ contact }: { contact: Contact }) {
  return (
    <View style={styles.block}>
      <Button label="Sign in" onPress={contact.signIn} />
      <Button label="Not now" variant="secondary" onPress={contact.close} />
    </View>
  );
}

/** What signing in gives (board OwnerSignIn). The number is not here, not even in part. */
function SignInStep({ who, isHome }: { who: string; isHome: boolean }) {
  const c = useColors();
  return (
    <>
      <View style={[styles.rows, { backgroundColor: c.page }]}>
        <InfoRow icon="phone" isTinted title="Phone number" note="Locked until you sign in">
          <Icon name="lock" size={22} color={c.ink} />
        </InfoRow>
      </View>
      <View style={styles.words}>
        <SectionTitle title="Sign in to see the number" />
        <Text style={[textStyles.body, { color: c.muted }]}>
          It is free. We bring you straight back to this page.
        </Text>
      </View>
      <View>
        <IconLine icon="phone" words={`Call ${who} yourself, no middleman`} />
        <IconLine icon="eye" words="Your number goes only to people you contact" />
        {isHome ? <IconLine icon="heart" words="Homes you save stay with you" /> : null}
      </View>
    </>
  );
}

/** With none left (board RevealLimit): what can still be done. */
function Meanwhile({ tone, onLeave }: { tone?: SectionTone; onLeave: () => void }) {
  const c = useColors();
  const isServices = tone === 'services';
  const go = (move: () => void) => () => {
    onLeave();
    move();
  };
  const opened: Href = isServices
    ? '/(services)/(account)/revealed'
    : '/(properties)/(account)/revealed';
  return (
    <>
      <SectionTitle title="Meanwhile" />
      <View style={[styles.rows, { backgroundColor: c.page }]}>
        <IconRow
          icon="phone"
          title="Numbers you opened"
          note="They are still free to call"
          // As `ContactPanel`: a `push` would stack a second set of tabs.
          onPress={go(() => router.dismissTo(opened, { withAnchor: true }))}
        />
        {isServices ? null : (
          <IconRow
            icon="pencil"
            title="Post what you need"
            note="Let owners write to you"
            onPress={go(() => router.push('/requirements/form'))}
          />
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  card: { padding: 14, gap: 6, borderRadius: radius.card, borderCurve: 'continuous' },
  rows: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  words: { marginTop: 4, gap: 4 },
});
