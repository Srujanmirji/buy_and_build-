import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useMutation, useQuery } from '@tanstack/react-query';
import { sendOtp } from '@/features/auth/auth.client';
import { formatPhone } from '@/features/reveals/contactState';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { TextField } from '@/features/ui/TextField';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { deleteAccount, getDeletionCheck } from './accountDeletion.client';
import { DELETION_FINAL, DELETION_GROUPS } from './accountDeletionCopy';

interface DeleteAccountSheetProps {
  isVisible: boolean;
  /** The account's own number, E.164. The code only ever goes here. */
  phone: string;
  onClose: () => void;
  /** Called once the server has deleted the account. */
  onDeleted: () => void;
}

/**
 * Account › Delete account (screen 13). App Review 5.1.1(v) and Google Play
 * both require it in the app.
 *
 * Explain, then confirm with a code texted to the account's own number. What
 * blocks deletion (an order on its way, money still owed) is asked first, so
 * nobody is sent a code for a deletion the server would refuse.
 *
 * Mounted only while open, so every opening starts from the explanation.
 */
export function DeleteAccountSheet({ isVisible, phone, onClose, onDeleted }: DeleteAccountSheetProps) {
  const c = useColors();
  const [step, setStep] = useState<'explain' | 'code'>('explain');
  const [code, setCode] = useState('');
  const [notice, setNotice] = useState('');

  const check = useQuery({ queryKey: ['account-deletion'], queryFn: getDeletionCheck, gcTime: 0 });

  const remove = useMutation({ mutationFn: deleteAccount, onSuccess: onDeleted });

  const send = useMutation({
    // The last code's refusal says nothing about the next one.
    onMutate: () => remove.reset(),
    mutationFn: async () => {
      const allowance = await sendOtp(phone);
      if (!allowance.allowed) {
        const minutes = Math.max(1, Math.ceil(allowance.retryAfterSeconds / 60));
        throw new Error(`Too many attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`);
      }
    },
    onSuccess: () => {
      setNotice(`Code sent to ${formatPhone(phone)}.`);
      setStep('code');
    },
  });

  const isBusy = send.isPending || remove.isPending;
  const error = send.error?.message ?? remove.error?.message ?? '';
  const blockers = check.data?.blockers ?? [];

  const footer =
    check.data?.canDelete !== true ? undefined : step === 'explain' ? (
      <View style={styles.footer}>
        <Button
          label={`Text a code to ${formatPhone(phone)}`}
          variant="destructive"
          isLoading={send.isPending}
          onPress={() => send.mutate()}
        />
        {__DEV__ ? (
          <Button
            label="Delete without a code (development)"
            variant="secondary"
            isLoading={remove.isPending}
            onPress={() => remove.mutate({ accessToken: `dev:${phone}` })}
          />
        ) : null}
        <Button label="Keep my account" variant="secondary" disabled={isBusy} onPress={onClose} />
      </View>
    ) : (
      <View style={styles.footer}>
        <Button
          label="Delete my account"
          variant="destructive"
          disabled={!/^\d{4,8}$/.test(code.trim())}
          isLoading={remove.isPending}
          onPress={() => remove.mutate({ phone, code: code.trim() })}
        />
        <Button label="Send a new code" variant="secondary" disabled={isBusy} onPress={() => send.mutate()} />
      </View>
    );

  return (
    <Sheet isVisible={isVisible} title="Delete account" onClose={isBusy ? () => {} : onClose} footer={footer}>
      {check.isPending ? <ActivityIndicator color={c.muted} accessibilityLabel="Checking your account" /> : null}

      {check.error ? (
        <View style={styles.block}>
          <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert">
            {check.error.message}
          </Text>
          <Button label="Try again" variant="secondary" onPress={() => void check.refetch()} />
        </View>
      ) : null}

      {check.data && !check.data.canDelete ? (
        <View style={styles.block}>
          <Text style={[textStyles.headline, { color: c.ink }]}>You can’t delete your account yet</Text>
          {blockers.map((blocker) => (
            <Text key={blocker.kind} style={[textStyles.body, { color: c.body }]}>
              {blocker.message}
            </Text>
          ))}
          <Text style={[textStyles.footnote, { color: c.muted }]}>Need help? Contact support from Account › Help and support.</Text>
        </View>
      ) : null}

      {check.data?.canDelete && step === 'explain' ? (
        <View style={styles.block}>
          {DELETION_GROUPS.map((group) => (
            <View key={group.heading} style={styles.group}>
              <Text style={[textStyles.caption, styles.groupHeading, { color: c.muted }]} accessibilityRole="header">
                {group.heading}
              </Text>
              {group.items.map((item) => (
                <Text key={item} style={[textStyles.subheadline, { color: c.body }]}>
                  {`• ${item}`}
                </Text>
              ))}
            </View>
          ))}
          <Text style={[textStyles.headline, { color: c.ink }]}>{DELETION_FINAL}</Text>
        </View>
      ) : null}

      {check.data?.canDelete && step === 'code' ? (
        <View style={styles.block}>
          {notice !== '' ? (
            <Text style={[textStyles.subheadline, { color: c.body }]} accessibilityLiveRegion="polite">
              {notice} Enter it to delete your account. This can’t be undone.
            </Text>
          ) : null}
          <TextField
            label="Code"
            value={code}
            onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 8))}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="sms-otp"
            autoFocus
          />
        </View>
      ) : null}

      {error !== '' ? (
        <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  group: { gap: 4 },
  groupHeading: { textTransform: 'uppercase' },
  footer: { gap: 8 },
});
