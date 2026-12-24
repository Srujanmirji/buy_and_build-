import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import type { SessionResponse } from '@buybuild/contracts/types';
import { mobileDigits } from '@buybuild/utils/formatters';
import { TermsAndPrivacy } from '@/features/account/TermsAndPrivacy';
import { sendOtp, signInAsDeveloper, verifyOtp } from '@/features/auth/auth.client';
import {
  groupMobile,
  isNetworkFailure,
  isPlausiblePhone,
  lockedMessage,
  resendSecondsLeft,
  sentNotice,
  signInErrorMessage,
} from '@/features/auth/signIn';
import { formatPhone } from '@/features/reveals/contactState';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { Button } from '@/features/ui/Button';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { TextLink } from '@/features/ui/TextLink';
import { useSession } from '@/lib/sessionContext';
import { useBottomInset } from '@/lib/useBottomInset';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { useColors } from '@/lib/useColors';
import { pageEdge, radius, textStyles } from '@/lib/theme';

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

const CODE_LENGTH = 6;
const PAGE_END = 24;
/** The digits are already 28: past this, ten of them no longer fit beside +91 on a 360 wide phone. */
const DIGIT_MAX_SCALE = 1.2;

export default function AuthScreen() {
  const c = useColors();
  const keyboard = useKeyboardInset();
  const bottomInset = useBottomInset();
  const { signIn, uncheckedReason } = useSession();
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [remaining, setRemaining] = useState(0);
  const [isBusy, setIsBusy] = useState(false);
  const [sentAt, setSentAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [shake] = useState(() => new Animated.Value(0));
  const isVerifying = useRef(false);

  const e164 = `+91${phone}`;
  const resendIn = step === 'code' ? resendSecondsLeft(sentAt, now) : 0;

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
    try {
      const allowance = await sendOtp(e164);
      // A locked number is a 200 with allowed:false — "no, for another 47
      // minutes" is an answer, not a fault.
      if (!allowance.allowed) {
        showError(lockedMessage(allowance.retryAfterSeconds));
        return;
      }
      setCode('');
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
    // No redirect here. The route guard sees the new session and decides.
    await signIn(session.sessionToken, session.user);
  };

  const submitCode = async (value: string) => {
    // iOS autofill and a tap on Sign in can arrive together; send the code once.
    if (isVerifying.current) return;
    if (value.length !== CODE_LENGTH) {
      showError(`Enter the ${CODE_LENGTH}-digit code.`);
      return;
    }
    isVerifying.current = true;
    setIsBusy(true);
    setError('');
    try {
      await beginSession(await verifyOtp(e164, value));
    } catch (cause) {
      setCode('');
      fail(cause);
    } finally {
      isVerifying.current = false;
      setIsBusy(false);
    }
  };

  const changeCode = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, CODE_LENGTH);
    setCode(digits);
    // The code from Messages arrives all at once: sign in without another tap.
    if (digits.length === CODE_LENGTH) void submitCode(digits);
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

  return (
    <View style={[styles.fill, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ headerShown: false }} />
      {/* Above the scroll view, so Close stays in reach and nothing slides behind the clock. */}
      <ScreenHeader isPinned leading="close" />
      <ScrollView
        style={{ marginBottom: keyboard }}
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + bottomInset }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
          {step === 'phone' ? 'Sign in' : 'Enter the code'}
        </Text>
        <Text style={[textStyles.body, styles.subtitle, { color: c.muted }]}>
          {step === 'phone'
            ? 'We will text you a 6-digit code.\nNo password to remember.'
            : `Sent to ${formatPhone(e164)}`}
        </Text>

        {/* Sent here while the saved sign-in is unchecked: no new code may be needed. Once it is confirmed, the route guard goes on to `?next=`. */}
        {uncheckedReason !== null && step === 'phone' ? (
          <View style={styles.unchecked}>
            <SessionUnchecked />
          </View>
        ) : null}

        <View style={styles.field}>
          <Text style={[textStyles.label, { color: c.ink }]}>{step === 'phone' ? 'Mobile number' : '6-digit code'}</Text>
          {step === 'phone' ? (
            <View style={[styles.phoneBox, { backgroundColor: c.surface }]}>
              <Text
                style={[textStyles.titleLight, { color: c.muted }]}
                maxFontSizeMultiplier={DIGIT_MAX_SCALE}
                accessibilityElementsHidden
                importantForAccessibility="no"
              >
                +91
              </Text>
              <TextInput
                style={[textStyles.title, styles.phoneInput, { color: c.ink }]}
                maxFontSizeMultiplier={DIGIT_MAX_SCALE}
                value={groupMobile(phone)}
                onChangeText={(text) => setPhone(mobileDigits(text))}
                onSubmitEditing={() => void requestCode()}
                placeholder="00000 00000"
                placeholderTextColor={c.placeholder}
                cursorColor={c.ink}
                selectionColor={c.muted}
                keyboardType="number-pad"
                autoComplete="tel-national"
                textContentType="telephoneNumber"
                editable={!isBusy}
                accessibilityLabel="Mobile number, India, plus 91"
                // The keyboard would cover the note above that signing in again may not be needed.
                autoFocus={uncheckedReason === null}
              />
            </View>
          ) : (
            <CodeBoxes code={code} onChange={changeCode} isEditable={!isBusy} />
          )}
        </View>

        {error !== '' ? (
          <Animated.View style={[styles.error, { transform: [{ translateX: shake }] }]} accessibilityRole="alert">
            <Text style={[textStyles.caption, { color: c.danger }]}>{error}</Text>
          </Animated.View>
        ) : null}

        <View style={styles.action}>
          <Button
            label={step === 'phone' ? 'Send code' : 'Sign in'}
            onPress={() => void (step === 'phone' ? requestCode() : submitCode(code))}
            isLoading={isBusy}
          />
        </View>

        {step === 'phone' ? (
          <View style={styles.legal}>
            <Text style={[textStyles.caption, { color: c.muted }]}>By continuing you agree to our</Text>
            <TermsAndPrivacy />
          </View>
        ) : (
          <View style={styles.resend}>
            <View style={styles.resendWords}>
              {resendIn > 0 ? (
                <Text style={[textStyles.body, { color: c.muted }]}>{`Resend code in ${resendIn} s`}</Text>
              ) : (
                <View style={styles.raisedLink}>
                  <TextLink label="Resend code" onPress={() => void requestCode()} isDisabled={isBusy} />
                </View>
              )}
              {remaining > 0 ? (
                <Text style={[textStyles.caption, { color: c.muted }]}>
                  {`${remaining} ${remaining === 1 ? 'code' : 'codes'} left before a pause`}
                </Text>
              ) : null}
            </View>
            <View style={styles.raisedLink}>
              <TextLink
                label="Change number"
                onPress={() => {
                  setStep('phone');
                  setCode('');
                  setError('');
                }}
              />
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
      </ScrollView>
    </View>
  );
}

/**
 * Six boxes drawn under one invisible field, so the phone's keyboard, a paste
 * and the code read from the SMS all arrive as they would in any text field.
 */
function CodeBoxes({ code, onChange, isEditable }: { code: string; onChange: (text: string) => void; isEditable: boolean }) {
  const c = useColors();
  return (
    <View>
      <View style={styles.boxes} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {Array.from({ length: CODE_LENGTH }, (_, index) => (
          <View key={index} style={[styles.codeBox, { backgroundColor: index === code.length ? c.raised : c.surface }]}>
            {index === code.length ? (
              <View style={[styles.caret, { backgroundColor: c.ink }]} />
            ) : (
              <Text style={[textStyles.title, { color: c.ink }]} maxFontSizeMultiplier={DIGIT_MAX_SCALE}>
                {code[index]}
              </Text>
            )}
          </View>
        ))}
      </View>
      <TextInput
        style={[StyleSheet.absoluteFill, styles.codeInput]}
        value={code}
        onChangeText={onChange}
        caretHidden
        keyboardType="number-pad"
        /* iPhone offers the code from Messages; Android reads it from the SMS. */
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={CODE_LENGTH}
        editable={isEditable}
        accessibilityLabel="6-digit code"
        autoFocus
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { paddingTop: 12, paddingHorizontal: pageEdge },
  subtitle: { marginTop: 4 },
  // It brings its own side margins.
  unchecked: { marginHorizontal: -pageEdge },
  field: { marginTop: 40, gap: 8 },
  phoneBox: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  // Android clips tall digits to a set line height, and the whole box is the target.
  phoneInput: { flex: 1, minHeight: 72, paddingTop: 0, paddingBottom: 0, marginBottom: 0, paddingHorizontal: 0, lineHeight: undefined },
  boxes: { flexDirection: 'row', gap: 12 },
  codeBox: {
    flex: 1,
    minHeight: 72,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  caret: { width: 2, height: 32 },
  // One dp wide letters: a tap anywhere puts the hidden cursor after the last digit, never between two.
  codeInput: { padding: 0, fontSize: 1, color: 'transparent', backgroundColor: 'transparent' },
  error: { marginTop: 8 },
  action: { marginTop: 16 },
  legal: { marginTop: 24 },
  resend: { marginTop: 20, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 },
  resendWords: { flexShrink: 1 },
  // Centres the 48 dp link on a 24 dp line.
  raisedLink: { marginTop: -12, flexShrink: 1 },
});
