import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { allowanceResetsOn, revealErrorMessage } from './contactState';
import type { Contact } from './useContact';

/**
 * Inside the contact sheet, before the number: says, before the tap, that the
 * owner gets the buyer's name and number (the API's consent rule), and what it
 * costs. Also none left, and an allowance that could not be checked.
 */
export function RevealSteps({ contact, who }: { contact: Contact; who: string }) {
  const c = useColors();
  const { state, error, isRevealing, reveal, close, retry } = contact;

  return (
    <View style={styles.block}>
      {state.kind === 'can_reveal' ? (
        <>
          {state.isFree ? null : (
            <Text style={[textStyles.labelStrong, { color: c.ink }]}>
              Revealing shares your name and number with {who}, so they can call you back.
            </Text>
          )}
          <Text style={[textStyles.body, { color: c.inkSoft }]}>
            {state.isFree
              ? 'You revealed this before, so it is free.'
              : `This uses 1 of your ${state.remaining} free ${state.remaining === 1 ? 'reveal' : 'reveals'} left this month.`}
          </Text>
          {/* Busy in flight: a second tap on a slow connection is a second request. */}
          <Button label="Reveal number" isLoading={isRevealing} onPress={reveal} />
          <Button label="Not now" variant="secondary" onPress={close} />
        </>
      ) : state.kind === 'quota_reached' ? (
        <>
          <Text style={[textStyles.labelStrong, { color: c.ink }]}>
            You&apos;ve used your {state.quota} free reveals this month.
          </Text>
          <Text style={[textStyles.body, { color: c.inkSoft }]}>
            They come back on {allowanceResetsOn(state.resetsAt, new Date())}. Numbers you&apos;ve already revealed stay in Account.
          </Text>
          {/* An owner with a paid plan gives this number free. Only the server knows, so ask it. */}
          <Text style={[textStyles.body, { color: c.inkSoft }]}>
            Some owners cover this for you. If this one doesn&apos;t, we&apos;ll tell you.
          </Text>
          <Button label="Try this number" isLoading={isRevealing} onPress={reveal} />
          <Button label="Not now" variant="secondary" onPress={close} />
        </>
      ) : state.kind === 'unavailable' ? (
        <>
          <Text style={[textStyles.body, { color: c.inkSoft }]}>Couldn&apos;t check your free reveals.</Text>
          <Button label="Try again" onPress={retry} />
        </>
      ) : null}

      {/* The server's own words: "no longer available", "used all five". */}
      {error ? (
        <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
          {revealErrorMessage(error)}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
});
