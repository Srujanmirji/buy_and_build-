import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import type { SessionResponse } from '@buybuild/contracts/types';
import { mobileDigits } from '@buybuild/utils/formatters';
import { LEGAL_PAGES, OPENS_IN_BROWSER, openSitePage } from '@/features/account/legalLinks';
import { sendOtp, signInAsDeveloper, verifyOtp } from '@/features/auth/auth.client';
import {
  isNetworkFailure,
  isPlausiblePhone,
  lockedMessage,
  resendSecondsLeft,
  sentNotice,
  signInErrorMessage,
} from '@/features/auth/signIn';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { Button } from '@/features/ui/Button';
import { useSession } from '@/lib/sessionContext';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';

/**
 * Sign-in (screen 21): phone, then the code that was texted to it.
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

export default function AuthScreen() {
  const c = useColors();
  const keyboard = useKeyboardInset();
  const { signIn, uncheckedReason } = useSession();
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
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
  const say = (message: string, setter: (text: string) => void) => {
    setter(message);
    if (message !== '') AccessibilityInfo.announceForAccessibility(message);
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
    say(signInErrorMessage(cause), setError);
    if (!isNetworkFailure(cause)) void shakeError();
  };

  const requestCode = async () => {
    if (!isPlausiblePhone(phone)) {
      say('Enter a 10-digit mobile number.', setError);
      return;
    }
    setIsBusy(true);
    setError('');
    try {
      const allowance = await sendOtp(e164);
      // A locked number is a 200 with allowed:false — "no, for another 47
      // minutes" is an answer, not a fault.
      if (!allowance.allowed) {
        say(lockedMessage(allowance.retryAfterSeconds), setError);
        return;
      }
      setCode('');
      setSentAt(Date.now());
      setNow(Date.now());
      setStep('code');
      say(sentNotice(e164, allowance.remaining), setNotice);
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
      say(`Enter the ${CODE_LENGTH}-digit code.`, setError);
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

  const fieldStyle = [styles.field, { borderColor: c.control, backgroundColor: c.surface }];

  return (
    <ScrollView
      style={{ backgroundColor: c.page, marginBottom: keyboard }}
      contentContainerStyle={styles.page}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: '' }} />
      {/* Sent here while the saved sign-in is unchecked: no new code may be needed. Once it is confirmed, the route guard goes on to `?next=`. */}
      {uncheckedReason !== null && step === 'phone' ? <SessionUnchecked /> : null}
      <Text style={[textStyles.largeTitle, { color: c.ink }]} accessibilityRole="header">
        Sign in
      </Text>
      <Text style={[textStyles.subheadline, { color: c.muted }]}>
        {step === 'phone'
          ? 'We will text you a 6-digit code. No password to remember.'
          : `Enter the code sent to ${e164}.`}
      </Text>

      {error !== '' ? (
        <Animated.View
          style={[styles.message, { backgroundColor: c.errorPale, borderColor: c.errorLine, transform: [{ translateX: shake }] }]}
          accessibilityRole="alert"
        >
          <Text style={[textStyles.headline, { color: c.error }]}>{error}</Text>
        </Animated.View>
      ) : null}

      {step === 'phone' ? (
        <View style={styles.group}>
          <Text style={[textStyles.footnote, styles.label, { color: c.muted }]}>
            Mobile number
          </Text>
          <View style={[fieldStyle, styles.phoneRow]}>
            <Text style={[textStyles.body, { color: c.muted }]} accessibilityElementsHidden importantForAccessibility="no">
              +91
            </Text>
            <TextInput
              style={[textStyles.body, styles.phoneInput, { color: c.ink }]}
              value={phone}
              onChangeText={(text) => setPhone(mobileDigits(text))}
              onSubmitEditing={() => void requestCode()}
              placeholder="98450 12345"
              placeholderTextColor={c.placeholder}
              keyboardType="number-pad"
              autoComplete="tel-national"
              textContentType="telephoneNumber"
              editable={!isBusy}
              accessibilityLabel="Mobile number, India, plus 91"
              // The keyboard would cover the note above that signing in again may not be needed.
              autoFocus={uncheckedReason === null}
            />
          </View>
        </View>
      ) : (
        <View style={styles.group}>
          <Text style={[textStyles.footnote, styles.label, { color: c.muted }]}>6-digit code</Text>
          <TextInput
            style={[fieldStyle, textStyles.title, styles.codeInput, { color: c.ink }]}
            value={code}
            onChangeText={changeCode}
            placeholder="••••••"
            placeholderTextColor={c.placeholder}
            keyboardType="number-pad"
            /* iPhone offers the code from Messages; Android reads it from the SMS. */
            textContentType="oneTimeCode"
            autoComplete="sms-otp"
            maxLength={CODE_LENGTH}
            editable={!isBusy}
            accessibilityLabel="6-digit code"
            autoFocus
          />
          {notice !== '' ? <Text style={[textStyles.footnote, { color: c.success }]}>{notice}</Text> : null}
        </View>
      )}

      <Button
        label={step === 'phone' ? 'Send code' : 'Sign in'}
        onPress={() => void (step === 'phone' ? requestCode() : submitCode(code))}
        isLoading={isBusy}
      />

      {step === 'code' ? (
        <View style={styles.row}>
          <Pressable
            onPress={() => void requestCode()}
            disabled={resendIn > 0 || isBusy}
            accessibilityRole="button"
            accessibilityState={{ disabled: resendIn > 0 || isBusy }}
            style={styles.link}
          >
            <Text style={[textStyles.headline, { color: resendIn > 0 ? c.muted : c.actionText }]}>
              {resendIn > 0 ? `Resend code in ${resendIn} s` : 'Resend code'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setStep('phone');
              setCode('');
              setError('');
              setNotice('');
            }}
            accessibilityRole="button"
            style={styles.link}
          >
            <Text style={[textStyles.headline, { color: c.actionText }]}>Change number</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Before sending, as the approved screen has it (DESIGN.md, screen 21). */}
      <View style={styles.legal}>
        <Text style={[textStyles.footnote, { color: c.muted }]}>
          By continuing you agree to the Terms of use and the Privacy policy.
        </Text>
        <View style={styles.row}>
          {LEGAL_PAGES.map((page) => (
            <Pressable
              key={page.path}
              onPress={() => openSitePage(page.path)}
              accessibilityRole="link"
              accessibilityHint={OPENS_IN_BROWSER}
              style={styles.link}
            >
              <Text style={[textStyles.footnote, styles.underline, { color: c.actionText }]}>{page.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/*
        Development only. Real sending needs a DLT-approved template the
        client's registration has not produced yet. `__DEV__` is compile-time
        false in a release build, so none of this reaches a shipped app.
      */}
      {__DEV__ ? (
        <Pressable onPress={() => void skipForDevelopment()} disabled={isBusy} accessibilityRole="button" style={styles.link}>
          <Text style={[textStyles.footnote, styles.center, { color: c.warning }]}>Developer sign-in (no SMS)</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, paddingTop: 16, gap: 16 },
  group: { gap: 6, marginTop: 8 },
  label: { textTransform: 'uppercase' },
  field: { borderWidth: 1, borderRadius: radius.control, borderCurve: 'continuous', minHeight: 52, paddingHorizontal: 14 },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  phoneInput: { flex: 1, minHeight: 50 },
  codeInput: { letterSpacing: 8 },
  message: { borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous', padding: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 16 },
  link: { minHeight: minTouch, justifyContent: 'center' },
  legal: { gap: 4, marginTop: 8 },
  underline: { textDecorationLine: 'underline' },
  center: { textAlign: 'center' },
});
