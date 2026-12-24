import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useMutation, useQuery } from '@tanstack/react-query';
import { sendOtp } from '@/features/auth/auth.client';
import { formatPhone } from '@/features/reveals/contactState';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { TextField } from '@/features/ui/TextField';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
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
 * Account › Delete account. App Review 5.1.1(v) and Google Play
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

  // By the buttons, not under the long explanation, where it could be off the screen.
  const problem =
    error !== '' ? (
      <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
        {error}
      </Text>
    ) : null;

  const footer =
    check.data?.canDelete !== true ? undefined : step === 'explain' ? (
      <View style={styles.footer}>
        {problem}
        <Button
          label={`Text a code to ${formatPhone(phone)}`}
          variant="destructive"
          isLoading={send.isPending}
          onPress={() => send.mutate()}
        />
        <Button label="Keep my account" variant="secondary" disabled={isBusy} onPress={onClose} />
        {__DEV__ ? (
          <Button
            label="Delete without a code (development)"
            variant="secondary"
            isLoading={remove.isPending}
            onPress={() => remove.mutate({ accessToken: `dev:${phone}` })}
          />
        ) : null}
      </View>
    ) : (
      <View style={styles.footer}>
        {problem}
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
      {check.isPending ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Checking your account"
          style={[styles.loading, { backgroundColor: c.raised }]}
        />
      ) : null}

      {check.error ? (
        <View style={styles.block}>
          <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
            {check.error.message}
          </Text>
          <Button label="Try again" variant="secondary" onPress={() => void check.refetch()} />
        </View>
      ) : null}

      {check.data && !check.data.canDelete ? (
        <View style={styles.block}>
          <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
            You can’t delete your account yet
          </Text>
          {blockers.map((blocker) => (
            <Text key={blocker.kind} style={[textStyles.body, { color: c.inkSoft }]}>
              {blocker.message}
            </Text>
          ))}
          <Text style={[textStyles.caption, { color: c.muted }]}>Need help? Contact support from Account › Help and support.</Text>
        </View>
      ) : null}

      {check.data?.canDelete && step === 'explain' ? (
        <View>
          <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
            This cannot be undone
          </Text>
          <View style={styles.groups}>
            {DELETION_GROUPS.map((group) => (
              <View key={group.heading}>
                <Text style={[textStyles.labelStrong, { color: c.ink }]} accessibilityRole="header">
                  {group.heading}
                </Text>
                <Text style={[textStyles.body, styles.groupText, { color: c.inkSoft }]}>{group.text}</Text>
              </View>
            ))}
          </View>
          <Text style={[textStyles.caption, styles.final, { color: c.muted }]}>{DELETION_FINAL}</Text>
        </View>
      ) : null}

      {check.data?.canDelete && step === 'code' ? (
        <View style={styles.block}>
          {notice !== '' ? (
            <Text style={[textStyles.body, { color: c.inkSoft }]} accessibilityLiveRegion="polite">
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
    </Sheet>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  loading: { width: '60%', height: 18, borderRadius: radius.pill },
  groups: { marginTop: 20, gap: 16 },
  groupText: { marginTop: 2 },
  final: { marginTop: 16 },
  footer: { gap: 8 },
});
