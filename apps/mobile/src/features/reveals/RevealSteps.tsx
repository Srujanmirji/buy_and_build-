import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BlockedNotice } from '@/features/account/BlockedNotice';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { Button } from '@/features/ui/Button';
import type { SectionTone } from '@/features/ui/tone';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { inlineNote, revealErrorMessage } from './contactState';
import { RevealLimitCard, RevealMeter } from './RevealCards';
import type { Contact } from './useContact';

/**
 * Inside the contact sheet, before the number: says, before the tap, that the
 * owner gets the buyer's name and number (the API's consent rule), and what it
 * costs. Also none left, and an allowance that could not be checked.
 */
export function RevealSteps({
  contact,
  who,
  tone,
  card,
}: {
  contact: Contact;
  who: string;
  tone?: SectionTone;
  /** A business's or builder's sheet: who gets what, drawn first, with the meter and the phone on the button. */
  card?: ReactNode;
}) {
  const c = useColors();
  const { state, error, isRevealing, isRetrying, reveal, close, retry } = contact;
  const problem = error ? revealErrorMessage(error) : '';
  useAnnounce(problem);
  const block = useAccountBlock();
  // Said above every button that can share them.
  const consent = (
    <Text style={[textStyles.label, { color: c.ink }]}>Revealing shares your name and number with {who}, so they can call you back.</Text>
  );

  // The server would refuse the reveal, a number seen before included.
  if (block) return <BlockedNotice block={block} onLeave={close} />;

  return (
    <View style={styles.block}>
      {card}
      {state.kind === 'can_reveal' ? (
        <>
          {state.isFree ? null : consent}
          {card && !state.isFree ? (
            <RevealMeter remaining={state.remaining} quota={state.quota} isSpending />
          ) : null}
          <Text style={[textStyles.body, { color: c.ink }]}>
            {state.isFree
              ? 'You revealed this before, so it is free.'
              : `This uses 1 of your ${state.remaining} free ${state.remaining === 1 ? 'reveal' : 'reveals'} left this month.`}
          </Text>
          {/* Busy in flight: a second tap on a slow connection is a second request. */}
          <Button
            label="Reveal number"
            icon={card ? 'phone' : undefined}
            isLoading={isRevealing}
            onPress={reveal}
          />
          <Button label="Not now" variant="quiet" onPress={close} />
        </>
      ) : state.kind === 'quota_reached' ? (
        <>
          <RevealLimitCard quota={state.quota} resetsAt={state.resetsAt} tone={tone} />
          {consent}
          <Button label="Try this number" isLoading={isRevealing} onPress={reveal} />
          <Button label="Not now" variant="quiet" onPress={close} />
        </>
      ) : state.kind === 'unavailable' ? (
        <>
          <Text style={[textStyles.body, { color: c.ink }]}>{inlineNote(state, who, false)}</Text>
          <Button label="Try again" isLoading={isRetrying} onPress={retry} />
        </>
      ) : state.kind === 'loading' ? (
        // A second try after a failed first one goes back to loading: the sheet stays filled.
        <>
          <Text style={[textStyles.body, { color: c.ink }]}>Checking your free reveals…</Text>
          <Button label="Try again" isLoading onPress={retry} />
        </>
      ) : null}

      {/* The server's own words: "no longer available", "used all five". */}
      {problem ? (
        <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {problem}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
});
