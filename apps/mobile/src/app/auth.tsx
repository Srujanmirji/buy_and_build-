import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, BackHandler, Keyboard, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SessionResponse } from '@buybuild/contracts/types';
import { AccountPerks } from '@/features/account/AccountPerks';
import { IconRow } from '@/features/account/IconRow';
import { OPENS_IN_BROWSER, openSitePage } from '@/features/account/legalLinks';
import { NoteCard } from '@/features/account/NoteCard';
import { RowCard } from '@/features/account/RowCard';
import { TermsAndPrivacy } from '@/features/account/TermsAndPrivacy';
import { sendOtp, signInAsDeveloper, verifyOtp } from '@/features/auth/auth.client';
import { CodeBoxes } from '@/features/auth/CodeBoxes';
import { ColourTop } from '@/features/auth/ColourTop';
import { LockedNotice } from '@/features/auth/LockedNotice';
import { PhoneField } from '@/features/auth/PhoneField';
import {
  CODE_LENGTH,
  codeFrom,
  EARLY_CODE_NOTE,
  isEarlyCode,
  isNetworkFailure,
  isPlausiblePhone,
  lockedMessage,
  resendSecondsLeft,
  sentNotice,
  shortCodeMessage,
  signInErrorMessage,
} from '@/features/auth/signIn';
import { formatPhone } from '@/features/reveals/contactState';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { useSession } from '@/lib/sessionContext';
import { useBottomInset } from '@/lib/useBottomInset';
import { useKeyboardCover } from '@/lib/useKeyboardInset';
import { useColors } from '@/lib/useColors';
import { pageEdge, textStyles } from '@/lib/theme';

/**
 * Sign-in: phone, then the code that was texted to it.
 *
 * Two steps rather than one screen with both fields: the code does not exist
 * until the number has been sent, and showing an empty box for it invites
 * people to guess at what to type.
 *
 * A full-screen modal with Close. Browsing never needs it (App Review
 * 5.1.1(v)); Close goes back to where you were. After signing in the route
 * guard takes you to `?next=`, the screen that asked.
 */
type Step = 'phone' | 'code';

const PAGE_END = 24;
const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
const clock = (at: number) => new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

export default function AuthScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardCover();
  const bottomInset = useBottomInset();
  const { signIn, uncheckedReason } = useSession();
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [lockedFor, setLockedFor] = useState('');
  const [lockedUntil, setLockedUntil] = useState('');
  const [refused, setRefused] = useState('');
  const [isCodeEarly, setIsCodeEarly] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const [isBusy, setIsBusy] = useState(false);
  const [sentAt, setSentAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [shake] = useState(() => new Animated.Value(0));
  const isVerifying = useRef(false);

  const { isScrolled, scrolling } = useScrolled(step);
  const e164 = `+91${phone}`;
  const resendIn = step === 'code' ? resendSecondsLeft(sentAt, now) : 0;
  const isUnchecked = uncheckedReason !== null && step === 'phone';
  const isLocked = step === 'phone' && lockedFor !== '';
  const isRefused = step === 'code' && refused !== '';

  // Ticks only while the Resend countdown is showing.
  useEffect(() => {
    if (resendIn === 0) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [resendIn]);

  /** Shown, and spoken: VoiceOver does not read text that merely appears. */
  const showError = (message: string) => {
    setError(message);
    AccessibilityInfo.announceForAccessibility(message);
  };

  /** A wrong code shakes the message, three times in 300 ms (IOS.md motion 9); still with Reduce Motion on. */
  const shakeError = async () => {
    if (await AccessibilityInfo.isReduceMotionEnabled()) return;
    shake.setValue(0);
    Animated.sequence(
      [8, -8, 6, -6, 3, 0].map((toValue) => Animated.timing(shake, { toValue, duration: 50, useNativeDriver: true })),
    ).start();
  };

  const fail = (cause: unknown) => {
    showError(signInErrorMessage(cause));
    if (!isNetworkFailure(cause)) void shakeError();
  };

  const requestCode = async () => {
    if (!isPlausiblePhone(phone)) {
      showError('Enter a 10-digit mobile number.');
      return;
    }
    setIsBusy(true);
    setError('');
    setLockedFor('');
    try {
      const allowance = await sendOtp(e164);
      // A locked number is a 200 with allowed:false — "no, for another 47
      // minutes" is an answer, not a fault.
      if (!allowance.allowed) {
        const message = lockedMessage(allowance.retryAfterSeconds);
        // The notice over the number says it; on the code step it stays under the boxes.
        if (step === 'phone') {
          setLockedFor(message);
          setLockedUntil(clock(Date.now() + allowance.retryAfterSeconds * 1000));
          AccessibilityInfo.announceForAccessibility(message);
        } else showError(message);
        return;
      }
      setCode('');
      setRefused('');
      setSentAt(Date.now());
      setNow(Date.now());
      setStep('code');
      setRemaining(allowance.remaining);
      AccessibilityInfo.announceForAccessibility(sentNotice(e164, allowance.remaining));
    } catch (cause) {
      fail(cause);
    } finally {
      setIsBusy(false);
    }
  };

  /**
   * A session without a token is not a session. The server returns one only
   * when asked as `client: 'native'`; storing nothing and looking signed in
   * would 401 on the next request.
   */
  const beginSession = async (session: SessionResponse) => {
    if (!session.sessionToken) throw new Error('The server did not return a session. Please try again.');
    // It would stay up over the page that opens next.
    Keyboard.dismiss();
    // No redirect here. The route guard sees the new session and decides.
    await signIn(session.sessionToken, session.user);
  };

  const submitCode = async (value: string) => {
    // iOS autofill and a tap on Sign in can arrive together; send the code once.
    if (isVerifying.current) return;
    if (value.length !== CODE_LENGTH) {
      showError(shortCodeMessage(value, refused));
      return;
    }
    isVerifying.current = true;
    setIsBusy(true);
    setError('');
    try {
      await beginSession(await verifyOtp(e164, value));
    } catch (cause) {
      setCode('');
      // Only a code the server turned down is shown in red; one that never reached it was not wrong.
      setRefused(isNetworkFailure(cause) ? '' : value);
      fail(cause);
    } finally {
      isVerifying.current = false;
      setIsBusy(false);
    }
  };

  const changeCode = (text: string) => {
    // The field stays editable while a code is checked, so the keyboard stays up; what is typed then is dropped.
    if (isBusy || isVerifying.current) return;
    const digits = codeFrom(text);
    // A seventh digit changes nothing, and must not send the code again.
    if (digits === code) return;
    setCode(digits);
    // A new digit retires the red code, or deleting back to nothing would bring it back.
    if (digits !== '') setRefused('');
    const isFull = digits.length === CODE_LENGTH;
    const isEarly = isFull && isEarlyCode(sentAt, Date.now());
    setIsCodeEarly(isEarly);
    if (isEarly) {
      // The note takes the place of an older message, such as "Enter the code".
      setError('');
      AccessibilityInfo.announceForAccessibility(EARLY_CODE_NOTE);
    }
    // The code from Messages arrives all at once: sign in without another tap.
    else if (isFull) void submitCode(digits);
  };

  const clearRefused = () => {
    setRefused('');
    setError('');
  };

  const skipForDevelopment = async () => {
    setIsBusy(true);
    setError('');
    try {
      await beginSession(await signInAsDeveloper(isPlausiblePhone(phone) ? e164 : '+919845012345'));
    } catch (cause) {
      fail(cause);
    } finally {
      setIsBusy(false);
    }
  };

  const changeNumber = useCallback(() => {
    setStep('phone');
    setCode('');
    setRefused('');
    setError('');
  }, []);

  // Android Back leaves the code step before it closes sign-in.
  useEffect(() => {
    if (step !== 'code') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      changeNumber();
      return true;
    });
    return () => back.remove();
  }, [step, changeNumber]);

  const errorLine =
    error !== '' ? (
      <Animated.View style={[styles.error, { transform: [{ translateX: shake }] }]} accessibilityRole="alert">
        <Icon name="warning" size={18} color={c.danger} />
        <Text style={[textStyles.noteStrong, styles.words, { color: c.danger }]}>{error}</Text>
      </Animated.View>
    ) : null;

  return (
    <View style={[styles.fill, { backgroundColor: c.surface }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        style={{ marginBottom: keyboard }}
        contentContainerStyle={{ paddingBottom: PAGE_END + bottomInset }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        {...scrolling}
      >
        {step === 'phone' ? (
          <ColourTop
            leading="close"
            title="Sign in"
            message={isLocked ? 'A short pause keeps your account safe.' : 'We text you a code. There is no password.'}
            picture={isLocked || isUnchecked ? undefined : 'houseCut'}
          />
        ) : (
          <ColourTop
            leading="back"
            onLeading={changeNumber}
            title="Enter the code"
            message={isRefused ? `Sent to ${formatPhone(e164)}` : 'It is in a text message from Buy N Build.'}
            picture={isRefused ? undefined : 'houseCut'}
          />
        )}

        {/* Sent here while the saved sign-in is unchecked: no new code may be needed. Once it is confirmed, the route guard goes on to `?next=`. */}
        {isUnchecked ? <SessionUnchecked isCompact /> : null}

        <View style={[styles.sides, { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }]}>
          <OverlapCard padding={16}>
            {isLocked ? <LockedNotice message={lockedFor} until={lockedUntil} /> : null}
            {step === 'phone' ? (
              <PhoneField
                phone={phone}
                onChange={(digits) => {
                  setPhone(digits);
                  setError('');
                  setLockedFor('');
                }}
                onSubmit={() => void requestCode()}
                isEditable={!isBusy}
                // The keyboard would cover the note above that signing in again may not be needed.
                isAutoFocused={uncheckedReason === null}
              />
            ) : (
              <View style={styles.codeField}>
                {isRefused ? null : (
                  <View style={styles.sent}>
                    <Icon name="message" color={c.accent} />
                    <Text style={[textStyles.label, styles.words, { color: c.ink }]}>{`Sent to ${formatPhone(e164)}`}</Text>
                    <TextLink label="Change" accessibilityLabel="Change number" onPress={changeNumber} isAtEnd />
                  </View>
                )}
                <Text style={[textStyles.labelSmall, { color: c.ink }]}>6-digit code</Text>
                <CodeBoxes code={code} refused={refused} onChange={changeCode} onClearRefused={clearRefused} />
              </View>
            )}
            {errorLine}
            {step === 'phone' && !isLocked && error === '' ? (
              <Text style={[textStyles.note, styles.hint, { color: c.muted }]}>10 digits, on the phone you have with you.</Text>
            ) : null}
            {step === 'code' && isCodeEarly && code !== '' && error === '' ? (
              <Text style={[textStyles.note, styles.hint, { color: c.ink }]}>{EARLY_CODE_NOTE}</Text>
            ) : null}
            <View style={styles.action}>
              <Button
                label={step === 'phone' ? 'Send code' : isRefused ? 'Try again' : 'Sign in'}
                onPress={() => void (step === 'phone' ? requestCode() : submitCode(code))}
                isLoading={isBusy}
              />
              {isRefused ? (
                <Button
                  label={resendIn > 0 ? `Send new code in ${resendIn} s` : 'Send new code'}
                  variant="secondary"
                  onPress={() => void requestCode()}
                  disabled={isBusy || resendIn > 0}
                />
              ) : null}
            </View>
          </OverlapCard>

          {step === 'phone' ? (
            isLocked ? (
              <WhileLocked />
            ) : (
              <>
                <View>
                  <Text style={[textStyles.note, styles.centre, { color: c.muted }]}>By continuing you agree to our</Text>
                  <TermsAndPrivacy />
                </View>
                <AccountPerks title="What you can do after" />
                <View style={styles.middle}>
                  <TextLink label="Look around first" onPress={goBack} />
                </View>
              </>
            )
          ) : isRefused ? (
            <WrongCode phone={formatPhone(e164)} onChangeNumber={changeNumber} remaining={remaining} />
          ) : (
            <>
              <RowCard>
                <IconRow
                  icon="clock"
                  title={resendIn > 0 ? `Send again in ${resendIn} ${resendIn === 1 ? 'second' : 'seconds'}` : 'Send a new code'}
                  detail={codesLeft(remaining)}
                  onPress={resendIn > 0 || isBusy ? undefined : () => void requestCode()}
                />
              </RowCard>
              <View style={styles.section}>
                <SectionTitle title="Code not come yet?" />
                <RowCard>
                  <IconRow icon="bolt" title="Check your signal" detail="A text can take up to a minute" />
                  <IconRow icon="pencil" title="Check the number" detail="One wrong digit sends it to someone else" />
                  <IconRow icon="message" title="Look in other folders" detail="Some phones put it under spam" />
                </RowCard>
              </View>
              <NoteCard icon="shield" title="Keep this code to yourself" message="Nobody from Buy N Build will ever call and ask for it." />
            </>
          )}

          {/*
            Development only. Real sending needs a DLT-approved template the
            client's registration has not produced yet. `__DEV__` is compile-time
            false in a release build, so none of this reaches a shipped app.
          */}
          {__DEV__ ? (
            <TextLink label="Developer sign-in (no SMS)" variant="low" onPress={() => void skipForDevelopment()} isDisabled={isBusy} />
          ) : null}
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
    </View>
  );
}

const codesLeft = (remaining: number) =>
  remaining > 0 ? `You can ask for ${remaining} more ${remaining === 1 ? 'code' : 'codes'} before a short pause` : undefined;

/** Under a code the server refused. */
function WrongCode({ phone, onChangeNumber, remaining }: { phone: string; onChangeNumber: () => void; remaining: number }) {
  const c = useColors();
  const left = codesLeft(remaining);
  return (
    <>
      <View style={styles.section}>
        <SectionTitle title="What usually goes wrong" />
        <RowCard>
          <IconRow icon="clock" title="You used an older text" detail="Only the newest code works" />
          <IconRow icon="pencil" title="Two digits got swapped" detail="Read it once more, slowly" />
          <IconRow icon="phone" title="The number is different" detail={`The code went to ${phone}`}>
            <TextLink label="Change" accessibilityLabel="Change number" onPress={onChangeNumber} isAtEnd />
          </IconRow>
        </RowCard>
      </View>
      {left ? <Text style={[textStyles.note, styles.centre, { color: c.muted }]}>{`${left}.`}</Text> : null}
      <NoteCard icon="help" message="Still stuck? We can help." tone="plain">
        <TextLink label="Get help" role="link" accessibilityHint={OPENS_IN_BROWSER} onPress={() => openSitePage('/support')} isAtEnd />
      </NoteCard>
      <NoteCard icon="shield" title="Keep this code to yourself" message="We will never call and ask you for it." />
    </>
  );
}

/** Under a paused number: everything that needs no account. */
function WhileLocked() {
  return (
    <>
      <View style={styles.section}>
        <SectionTitle title="While you wait" />
        <RowCard>
          <IconRow icon="home" title="See homes" detail="No sign in needed" onPress={() => router.dismissTo('/')} />
          <IconRow icon="shop" title="Check material rates" detail="Cement, steel and more" onPress={() => router.dismissTo('/materials')} />
          <IconRow icon="wrench" title="Find a mason or plumber" detail="See their work" onPress={() => router.dismissTo('/services')} />
        </RowCard>
      </View>
      <NoteCard
        icon="shield"
        title="Was this not you?"
        message="Someone may have typed your number by mistake. They cannot get in without the code on your phone."
      />
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sides: { gap: 14 },
  words: { flex: 1, minWidth: 0 },
  codeField: { gap: 8 },
  sent: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: -8 },
  error: { marginTop: 10, flexDirection: 'row', gap: 8 },
  hint: { marginTop: 8 },
  action: { marginTop: 16, gap: 10 },
  section: { marginTop: 6, gap: 10 },
  centre: { textAlign: 'center' },
  middle: { alignItems: 'center' },
});
