import { useEffect } from 'react';
import { router, usePathname } from 'expo-router';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSession } from '@/lib/sessionContext';
import { allowanceResetsOn, contactState, formatPhone, type SubjectType } from './contactState';
import { useContactReveals, useRevealContact } from './useReveals';
import { colors, fonts, radius } from '@/lib/theme';

interface ContactPanelProps {
  subjectType: SubjectType;
  subjectCode: string;
  /** Who the number belongs to, before we know their name: "the owner". */
  who: string;
}

/**
 * How somebody reaches the owner of a property or a business.
 *
 * The number is asked for, never preloaded. It arrives in the response to the
 * reveal and lives in this panel's state until the screen closes — not in the
 * listing, not in the catalogue cache, not on disk. That is the contact-gating
 * rule: a locked number is absent from everything the app holds, not hidden
 * in it.
 *
 * Spending one of five monthly reveals is a real cost, so the button says so
 * before it is pressed rather than after.
 */
export function ContactPanel({ subjectType, subjectCode, who }: ContactPanelProps) {
  const { user } = useSession();
  const path = usePathname();
  const summary = useContactReveals(user?.id ?? null);
  const reveal = useRevealContact();
  const { reset } = reveal;

  // The number was given to the person who asked, for this subject. A sign-out
  // or another subject drops it rather than leaving it on screen.
  useEffect(() => reset, [reset, user?.id, subjectType, subjectCode]);

  // Revealed: the one state that holds a number, and only after it was asked for.
  if (user !== null && reveal.data) {
    const { name, phone, revealsRemaining, wasAlreadyRevealed } = reveal.data;
    return (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Contact</Text>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.phone} selectable>
          {formatPhone(phone)}
        </Text>
        <Pressable
          style={styles.button}
          onPress={() => void Linking.openURL(`tel:${phone}`)}
          accessibilityRole="button"
          accessibilityLabel={`Call ${name}`}
        >
          <Text style={styles.buttonText}>Call {name}</Text>
        </Pressable>
        <Text style={styles.muted}>
          {wasAlreadyRevealed
            ? 'You had this number already — no reveal used.'
            : `${revealsRemaining} free ${revealsRemaining === 1 ? 'reveal' : 'reveals'} left this month.`}
        </Text>
      </View>
    );
  }

  const state = contactState({
    isSignedIn: user !== null,
    summary: summary.data,
    hasError: summary.isError,
    subjectType,
    subjectCode,
  });

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Contact</Text>

      {state.kind === 'signed_out' ? (
        <>
          <Text style={styles.body}>
            Sign in to see {who}&apos;s phone number. Every account can see five a month, free.
          </Text>
          {/* Comes back here after signing in — this is the moment people sign in. */}
          <Pressable
            style={styles.button}
            onPress={() => router.push(`/auth?next=${encodeURIComponent(path)}`)}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>Sign in</Text>
          </Pressable>
        </>
      ) : null}

      {state.kind === 'loading' ? <ActivityIndicator /> : null}

      {state.kind === 'unavailable' ? (
        <>
          <Text style={styles.errorText}>Could not check your reveals.</Text>
          <Pressable
            style={styles.buttonQuiet}
            onPress={() => void summary.refetch()}
            accessibilityRole="button"
          >
            <Text style={styles.buttonQuietText}>Try again</Text>
          </Pressable>
        </>
      ) : null}

      {state.kind === 'can_reveal' ? (
        <>
          <Pressable
            style={[styles.button, reveal.isPending && styles.buttonDisabled]}
            // Disabled in flight: a second tap on a slow connection is a
            // second request, and the panel should not depend on the server
            // forgiving it.
            disabled={reveal.isPending}
            onPress={() => reveal.mutate({ subjectType, subjectCode })}
            accessibilityRole="button"
            accessibilityState={{ disabled: reveal.isPending }}
          >
            <Text style={styles.buttonText}>
              {reveal.isPending
                ? 'Getting the number…'
                : state.isFree
                  ? 'Show phone number again'
                  : 'Show phone number'}
            </Text>
          </Pressable>
          <Text style={styles.muted}>
            {state.isFree
              ? 'You have revealed this before, so it is free.'
              : `Uses 1 of your ${state.quota} free reveals this month · ${state.remaining} left.`}
          </Text>
          {/* Said before the tap: this is what the buyer agrees to. */}
          {state.isFree ? null : (
            <Text style={styles.body}>
              Revealing shares your name and number with {who}, so they can call you back.
            </Text>
          )}
        </>
      ) : null}

      {state.kind === 'quota_reached' ? (
        <Text style={styles.body}>
          You have used all {state.quota} free reveals this month. They come back on{' '}
          {allowanceResetsOn(new Date())}.
        </Text>
      ) : null}

      {/* The server's own words — "no longer available", "used all five". */}
      {reveal.error ? (
        <Text style={styles.errorText} accessibilityLiveRegion="polite">
          {reveal.error.message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
    gap: 10,
    marginTop: 14,
  },
  cardTitle: { fontSize: 16, fontFamily: fonts.headingBold, color: colors.ink },
  body: { fontSize: 13, fontFamily: fonts.regular, color: colors.body, lineHeight: 19 },
  name: { fontSize: 15, fontFamily: fonts.bold, color: colors.ink },
  phone: { fontSize: 24, fontFamily: fonts.heading, color: colors.ink, letterSpacing: 0.5 },
  muted: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted },
  errorText: { color: colors.error, fontFamily: fonts.bold, fontSize: 13 },
  button: {
    backgroundColor: colors.action,
    borderRadius: radius.control,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  buttonDisabled: { backgroundColor: colors.placeholder },
  buttonText: { color: colors.onAction, fontFamily: fonts.bold, fontSize: 14 },
  buttonQuiet: {
    borderColor: colors.control,
    borderWidth: 1,
    borderRadius: radius.control,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonQuietText: { color: colors.ink, fontFamily: fonts.bold, fontSize: 13 },
});
