import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, BackHandler, Keyboard, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SessionResponse } from '@buybuild/contracts/types';
import { TermsAndPrivacy } from '@/features/account/TermsAndPrivacy';
import { sendOtp, signInAsDeveloper, verifyOtp } from '@/features/auth/auth.client';
import { CodeBoxes } from '@/features/auth/CodeBoxes';
import { HeaderHouse } from '@/features/auth/HeaderHouse';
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
import { CutOut } from '@/features/ui/CutOut';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { useSession } from '@/lib/sessionContext';
import { useBottomInset } from '@/lib/useBottomInset';
import { useKeyboardCover } from '@/lib/useKeyboardInset';
import { useColors } from '@/lib/useColors';
import { displayMaxScale, pageEdge, scale, textStyles } from '@/lib/theme';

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
const PHONE_NOTE = 'We will text you a 6-digit code.\nNo password to remember.';
/** The small house starts 14 above the Close button, which the header puts 8 down. */
const SMALL_HOUSE_TOP = 8 - 14;
/** Height from the status bar to the foot of Send code with the house showing. Less than this and it gives way. */
const ROOM_WITH_HOUSE = 500;
/** How far the card reaches up into the header: under the house, under the locked notice, or barely. */
const LIFT = { house: 56, locked: 104, plain: 28 };
/** The house's room under the words: the code step's subtitle is one line shorter, and both headers are drawn 396. */
const HOUSE_SPACE = { phone: 108, code: 130 };

export default function AuthScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardCover();
  const bottomInset = useBottomInset();
  const { height } = useWindowDimensions();
  const { signIn, uncheckedReason } = useSession();
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [lockedFor, setLockedFor] = useState('');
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
  // iPhone's scroll view already starts below the status bar.
  const underClock = process.env.EXPO_OS === 'ios' ? 0 : insets.top;
  const resendIn = step === 'code' ? resendSecondsLeft(sentAt, now) : 0;
  const isUnchecked = uncheckedReason !== null && step === 'phone';
  const isLocked = step === 'phone' && lockedFor !== '';
  const hasHouse = !isUnchecked && !isLocked && !(keyboard > 0 && height - keyboard < insets.top + ROOM_WITH_HOUSE);
  const lift = isUnchecked ? 0 : isLocked ? LIFT.locked : hasHouse ? LIFT.house : LIFT.plain;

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
        <Text style={[textStyles.noteStrong, { color: c.danger }]}>{error}</Text>
      </Animated.View>
    ) : null;

  return (
    <View style={[styles.fill, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        style={{ marginBottom: keyboard }}
        contentContainerStyle={{ paddingBottom: PAGE_END + bottomInset }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        {...scrolling}
      >
        <View>
          <ScreenHeader
            tone="properties"
            leading="close"
            // Locked, the words are drawn lower than the header's own title, so they are drawn here.
            title={isLocked ? undefined : step === 'phone' ? 'Sign in' : 'Enter the code'}
            subtitle={isLocked ? undefined : step === 'phone' ? PHONE_NOTE : `Sent to ${formatPhone(e164)}`}
            overlap={lift}
          >
            {isLocked ? <LockedTitle /> : null}
            {hasHouse ? <HeaderHouse space={HOUSE_SPACE[step]} width={324} /> : null}
          </ScreenHeader>
          {isLocked ? (
            <View style={[styles.smallHouse, { top: underClock + SMALL_HOUSE_TOP, right: pageEdge + insets.right }]}>
              <CutOut name="houseCut" height={111 * scale} />
            </View>
          ) : null}
        </View>

        {/* Sent here while the saved sign-in is unchecked: no new code may be needed. Once it is confirmed, the route guard goes on to `?next=`. */}
        {isUnchecked ? <SessionUnchecked isCompact /> : null}

        <View style={{ paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }}>
          <OverlapCard lift={lift}>
            {isLocked ? <LockedNotice message={lockedFor} /> : null}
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
                <Text style={[textStyles.labelSmall, { color: c.ink }]}>6-digit code</Text>
                <CodeBoxes code={code} refused={refused} onChange={changeCode} onClearRefused={clearRefused} />
              </View>
            )}
            {errorLine}
            {step === 'code' && isCodeEarly && code !== '' && error === '' ? (
              <Text style={[textStyles.note, styles.error, { color: c.ink }]}>{EARLY_CODE_NOTE}</Text>
            ) : null}
            <View style={styles.action}>
              <Button
                label={step === 'phone' ? 'Send code' : 'Sign in'}
                onPress={() => void (step === 'phone' ? requestCode() : submitCode(code))}
                isLoading={isBusy}
              />
            </View>
          </OverlapCard>

          <View style={styles.under}>
            {step === 'phone' ? (
              <View>
                <Text style={[textStyles.note, styles.centre, { color: c.muted }]}>By continuing you agree to our</Text>
                <TermsAndPrivacy />
              </View>
            ) : (
              <View style={styles.resend}>
                <View style={styles.resendWords}>
                  {resendIn > 0 ? (
                    <Text style={[textStyles.bodySmall, { color: c.ink }]}>{`Resend code in ${resendIn} s`}</Text>
                  ) : (
                    <View style={styles.raisedLink}>
                      <TextLink label="Resend code" onPress={() => void requestCode()} isDisabled={isBusy} />
                    </View>
                  )}
                  {remaining > 0 ? (
                    <Text style={[textStyles.note, { color: c.muted }]}>
                      {`${remaining} ${remaining === 1 ? 'code' : 'codes'} left before a pause`}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.changeNumber}>
                  <TextLink label="Change number" onPress={changeNumber} />
                </View>
              </View>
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
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="properties" />
    </View>
  );
}

/** "Sign in" and its note, 26 under the Close row: the header gives 18 of that. */
function LockedTitle() {
  const c = useColors();
  return (
    <View style={styles.lockedTitle}>
      <Text style={[textStyles.pageTitle, { color: c.ink }]} accessibilityRole="header" maxFontSizeMultiplier={displayMaxScale}>
        Sign in
      </Text>
      <Text style={[textStyles.body, styles.lockedNote, { color: c.ink }]}>{PHONE_NOTE}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  smallHouse: { position: 'absolute', width: 200 * scale, pointerEvents: 'none' },
  codeField: { gap: 8 },
  error: { marginTop: 10 },
  action: { marginTop: 12 },
  under: { paddingTop: 14 },
  centre: { textAlign: 'center' },
  lockedTitle: { marginTop: 8 },
  lockedNote: { marginTop: 4 },
  changeNumber: { flexShrink: 1 },
  resend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  resendWords: { flexShrink: 1 },
  // Centres the 48 dp link on its line.
  raisedLink: { marginTop: -12, flexShrink: 1 },
});
