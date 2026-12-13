import { useEffect, useState } from 'react';
import { router, usePathname } from 'expo-router';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { StatusPill } from '@/features/ui/StatusPill';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { allowanceResetsOn, contactState, formatPhone, revealErrorMessage, type SubjectType } from './contactState';
import { useContactReveals, useRevealContact } from './useReveals';

interface ContactPanelProps {
  subjectType: SubjectType;
  subjectCode: string;
  /** Who the number belongs to, before we know their name: "the owner". */
  who: string;
  /** The poster's public name, when the listing has one: the sheet says "Contact Ravi K.". */
  name?: string | null;
}

/**
 * Contact owner (screen 7): a button under the price with what it costs, then
 * a sheet that says, before the tap, that the owner gets the buyer's name and
 * number (the API's consent rule).
 *
 * The number is asked for, never preloaded. It arrives in the response to the
 * reveal and lives in this component's state until the screen closes: not in
 * the listing, not in a cache, not on disk. That is the contact-gating rule:
 * a locked number is absent from everything the app holds, not hidden in it.
 */
export function ContactPanel({ subjectType, subjectCode, who, name }: ContactPanelProps) {
  const c = useColors();
  const { user } = useSession();
  const path = usePathname();
  const summary = useContactReveals(user?.id ?? null);
  const reveal = useRevealContact();
  const { reset } = reveal;
  const [isOpen, setOpen] = useState(false);

  // The number was given to the person who asked, for this subject. A sign-out
  // or another subject drops it rather than leaving it on screen.
  useEffect(() => reset, [reset, user?.id, subjectType, subjectCode]);

  const state = contactState({
    isSignedIn: user !== null,
    summary: summary.data,
    hasError: summary.isError,
    subjectType,
    subjectCode,
  });
  const revealed = user !== null ? reveal.data : undefined;
  const label = name ? `Contact ${name}` : `Contact ${who}`;

  // Signed out, this is the moment people sign in; it comes back here after.
  const open = () =>
    state.kind === 'signed_out' ? router.push(`/auth?next=${encodeURIComponent(path)}`) : setOpen(true);

  return (
    <View style={styles.inline}>
      <Button
        label={revealed ? 'Show number' : who === 'the owner' ? 'Contact owner' : 'Show number'}
        onPress={open}
        isLoading={state.kind === 'loading'}
      />
      <Text style={[textStyles.footnote, { color: c.muted }]}>{inlineNote(state, who, Boolean(revealed))}</Text>

      <Sheet isVisible={isOpen} title={revealed ? revealed.name : label} onClose={() => setOpen(false)}>
        {revealed ? (
          <View style={styles.block} accessibilityLiveRegion="polite">
            <StatusPill label="Number shown" tone="success" />
            <Text style={[textStyles.largeTitle, { color: c.ink }]} selectable accessibilityLabel={`Phone number ${formatPhone(revealed.phone)}`}>
              {formatPhone(revealed.phone)}
            </Text>
            <Text style={[textStyles.subheadline, { color: c.muted }]}>
              {revealed.wasAlreadyRevealed
                ? 'You had this number already, so no reveal was used.'
                : `${who === 'the owner' ? 'The owner' : 'They'} can see your name and number. ${revealed.revealsRemaining} free ${revealed.revealsRemaining === 1 ? 'reveal' : 'reveals'} left this month.`}{' '}
              Find it again in Account.
            </Text>
            <Button label={`Call ${revealed.name}`} onPress={() => void Linking.openURL(`tel:${revealed.phone}`)} />
            {/* A listing's second number comes only with the first. */}
            {revealed.secondaryPhone ? (
              <Button
                label={`Also ${formatPhone(revealed.secondaryPhone)}`}
                variant="secondary"
                onPress={() => void Linking.openURL(`tel:${revealed.secondaryPhone}`)}
              />
            ) : null}
          </View>
        ) : state.kind === 'can_reveal' ? (
          <View style={styles.block}>
            {state.isFree ? null : (
              <View style={[styles.box, { backgroundColor: c.surfaceDim }]}>
                {/* Said before the tap, in bold: this is what the buyer agrees to. */}
                <Text style={[textStyles.headline, { color: c.ink }]}>
                  Revealing shares your name and number with {who}, so they can call you back.
                </Text>
              </View>
            )}
            <Text style={[textStyles.subheadline, { color: c.muted }]}>
              {state.isFree
                ? 'You revealed this before, so it is free.'
                : `This uses 1 of your ${state.remaining} free ${state.remaining === 1 ? 'reveal' : 'reveals'} left this month.`}
            </Text>
            <Button
              label="Show number"
              // Disabled in flight: a second tap on a slow connection is a second request.
              isLoading={reveal.isPending}
              onPress={() => reveal.mutate({ subjectType, subjectCode })}
            />
            <Button label="Not now" variant="secondary" onPress={() => setOpen(false)} />
          </View>
        ) : state.kind === 'quota_reached' ? (
          <View style={styles.block}>
            <View style={[styles.box, { backgroundColor: c.surfaceDim }]}>
              <Text style={[textStyles.body, { color: c.ink }]}>
                <Text style={textStyles.headline}>You&apos;ve used your {state.quota} free reveals this month.</Text> They
                come back on {allowanceResetsOn(new Date())}. Numbers you&apos;ve already revealed stay in Account.
              </Text>
            </View>
            <Button label="Not now" variant="secondary" onPress={() => setOpen(false)} />
          </View>
        ) : state.kind === 'unavailable' ? (
          <View style={styles.block}>
            <Text style={[textStyles.body, { color: c.ink }]}>Couldn&apos;t check your free reveals.</Text>
            <Button label="Try again" onPress={() => void summary.refetch()} />
          </View>
        ) : null}

        {/* The server's own words: "no longer available", "used all five". */}
        {reveal.error ? (
          <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert">
            {revealErrorMessage(reveal.error)}
          </Text>
        ) : null}
      </Sheet>
    </View>
  );
}

/** The line under the button: what tapping costs, before it is tapped. */
function inlineNote(state: ReturnType<typeof contactState>, who: string, isRevealed: boolean): string {
  if (isRevealed) return 'You have this number. Tap to see it again.';
  switch (state.kind) {
    case 'signed_out':
      return `Sign in to see ${who}'s number. Five a month, free.`;
    case 'can_reveal':
      return state.isFree
        ? 'You revealed this before, so it is free.'
        : `Shows ${who}'s number. ${state.remaining} of your ${state.quota} free reveals left this month.`;
    case 'quota_reached':
      return `No free reveals left this month. They come back on ${allowanceResetsOn(new Date())}.`;
    case 'unavailable':
      return 'Couldn’t check your free reveals.';
    case 'loading':
      return '';
  }
}

const styles = StyleSheet.create({
  inline: { gap: 8, marginTop: 10 },
  block: { gap: 12 },
  box: { padding: 14, borderRadius: radius.control },
});
