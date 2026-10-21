import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { sendOtp, signInAsDeveloper, verifyOtp } from '@/features/auth/auth.client';
import type { SessionResponse } from '@buybuild/contracts/types';
import { useSession } from '@/lib/sessionContext';

/**
 * Phone, then the code that was texted to it.
 *
 * Two steps rather than one screen with both fields: the code does not exist
 * until the number has been sent, and showing an empty box for it invites
 * people to guess at what to type.
 */
type Step = 'phone' | 'code';

/** Ten digits, as they are written in India. The +91 is added on send. */
function isPlausiblePhone(digits: string): boolean {
  return /^[6-9][0-9]{9}$/.test(digits);
}

export default function AuthScreen() {
  const { signIn } = useSession();
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const e164 = `+91${phone}`;

  const run = async (work: () => Promise<void>) => {
    setIsBusy(true);
    setError('');
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Something went wrong.');
    } finally {
      setIsBusy(false);
    }
  };

  const requestCode = () =>
    run(async () => {
      if (!isPlausiblePhone(phone)) {
        setError('Enter a 10-digit mobile number.');
        return;
      }

      const allowance = await sendOtp(e164);

      // A locked number is a 200 with allowed:false — the caller asked whether
      // it may send, and "no, for another 47 minutes" is an answer, not a
      // fault. The server sends seconds; a person needs minutes.
      if (!allowance.allowed) {
        const minutes = Math.ceil(allowance.retryAfterSeconds / 60);
        setError(
          minutes > 0
            ? `Too many attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`
            : 'Too many attempts. Try again later.',
        );
        return;
      }

      setNotice(
        allowance.remaining > 0
          ? `Code sent to ${e164}. ${allowance.remaining} ${allowance.remaining === 1 ? 'try' : 'tries'} left.`
          : `Code sent to ${e164}.`,
      );
      setStep('code');
    });

  /**
   * A session without a token is not a session.
   *
   * The server returns one only when asked as `client: 'native'`. Storing an
   * empty string instead would look signed in and 401 on the next request,
   * which is the confusing half of a bug rather than the visible half.
   */
  const beginSession = async (session: SessionResponse) => {
    if (!session.sessionToken) {
      throw new Error('The server did not return a session. Please try again.');
    }

    // No redirect here. The route guard sees the new session and decides —
    // back to where you were, or onboarding first. Redirecting from both
    // places meant whichever ran last won, and it was usually home.
    await signIn(session.sessionToken, session.user);
  };

  const submitCode = () => run(async () => beginSession(await verifyOtp(e164, code.trim())));

  const skipForDevelopment = () =>
    run(async () =>
      beginSession(await signInAsDeveloper(isPlausiblePhone(phone) ? e164 : '+919845012345')),
    );

  return (
    <View style={styles.page}>
      <Text style={styles.title}>Sign in</Text>
      <Text style={styles.subtitle}>
        {step === 'phone'
          ? 'We will text you a 6-digit code. No password to remember.'
          : `Enter the code sent to ${e164}.`}
      </Text>

      {error !== '' && (
        <View style={styles.error} accessibilityRole="alert">
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {step === 'phone' ? (
        <View style={styles.field}>
          <Text style={styles.label}>Mobile number</Text>
          <View style={styles.phoneRow}>
            <Text style={styles.prefix}>+91</Text>
            <TextInput
              style={styles.phoneInput}
              value={phone}
              onChangeText={(text) => setPhone(text.replace(/\D/g, '').slice(0, 10))}
              placeholder="98450 12345"
              keyboardType="number-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              maxLength={10}
              editable={!isBusy}
            />
          </View>
        </View>
      ) : (
        <View style={styles.field}>
          <Text style={styles.label}>6-digit code</Text>
          <TextInput
            style={styles.input}
            value={code}
            onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 6))}
            placeholder="123456"
            keyboardType="number-pad"
            /* Android reads the code straight out of the SMS. */
            autoComplete="sms-otp"
            textContentType="oneTimeCode"
            maxLength={6}
            editable={!isBusy}
            autoFocus
          />
          {notice !== '' && <Text style={styles.notice}>{notice}</Text>}
        </View>
      )}

      <Pressable
        style={[styles.button, isBusy && styles.buttonBusy]}
        onPress={step === 'phone' ? requestCode : submitCode}
        disabled={isBusy}
        accessibilityRole="button"
      >
        {isBusy ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>
            {step === 'phone' ? 'Send verification code' : 'Sign in'}
          </Text>
        )}
      </Pressable>

      {step === 'code' && (
        <Pressable
          onPress={() => {
            setStep('phone');
            setCode('');
            setError('');
          }}
          accessibilityRole="button"
        >
          <Text style={styles.link}>Change number</Text>
        </Pressable>
      )}

      {/*
        Development only. Real sending needs a DLT-approved template the
        client's registration has not produced yet, so without this there is no
        way to work on anything behind sign-in. `__DEV__` is compile-time false
        in a release build, so none of this reaches a shipped app.
      */}
      {__DEV__ && (
        <Pressable onPress={skipForDevelopment} disabled={isBusy} accessibilityRole="button">
          <Text style={styles.devLink}>Developer sign-in (no SMS)</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 24, paddingTop: 80, gap: 16, backgroundColor: '#f8fafc' },
  title: { fontSize: 30, fontWeight: '800', color: '#0f172a' },
  subtitle: { fontSize: 13, color: '#64748b', lineHeight: 19 },
  field: { gap: 6, marginTop: 8 },
  label: { fontSize: 11, fontWeight: '700', color: '#64748b', textTransform: 'uppercase' },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderColor: '#cbd5e1',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  prefix: { fontSize: 16, fontWeight: '700', color: '#475569', marginRight: 8 },
  phoneInput: { flex: 1, paddingVertical: 14, fontSize: 16, color: '#0f172a' },
  input: {
    backgroundColor: '#fff',
    borderColor: '#cbd5e1',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 20,
    letterSpacing: 6,
    color: '#0f172a',
  },
  notice: { fontSize: 12, color: '#047857', fontWeight: '600' },
  button: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonBusy: { opacity: 0.7 },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  link: { color: '#475569', fontWeight: '700', fontSize: 12, textAlign: 'center', paddingVertical: 8 },
  devLink: {
    color: '#b45309',
    fontWeight: '700',
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 12,
    marginTop: 'auto',
  },
  error: { backgroundColor: '#fff1f2', borderColor: '#fecdd3', borderWidth: 1, borderRadius: 12, padding: 14 },
  errorText: { color: '#9f1239', fontWeight: '700', fontSize: 13 },
});
