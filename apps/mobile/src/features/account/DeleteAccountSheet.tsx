import { StyleSheet, Text, View } from 'react-native';
import { formatPhone } from '@/features/reveals/contactState';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { TextField } from '@/features/ui/TextField';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { DELETION_FINAL, DELETION_GROUPS } from './accountDeletionCopy';
import { useAccountDeletion } from './useAccountDeletion';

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
  const flow = useAccountDeletion(phone, onDeleted);
  const { stage, error, isBusy } = flow;

  // By the buttons, not under the long explanation, where it could be off the screen.
  const problem =
    error !== '' ? (
      <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
        {error}
      </Text>
    ) : null;

  const footer =
    stage === 'explain' ? (
      <View style={styles.footer}>
        {problem}
        <Button
          label={`Text a code to ${formatPhone(phone)}`}
          variant="destructive"
          isLoading={flow.isSending}
          onPress={flow.sendCode}
        />
        <Button label="Keep my account" variant="secondary" disabled={isBusy} onPress={onClose} />
        {__DEV__ ? (
          <Button
            label="Delete without a code (development)"
            variant="secondary"
            isLoading={flow.isDeleting}
            onPress={flow.deleteInDevelopment}
          />
        ) : null}
      </View>
    ) : stage === 'code' ? (
      <View style={styles.footer}>
        {problem}
        <Button
          label="Delete my account"
          variant="destructive"
          disabled={!flow.canConfirm}
          isLoading={flow.isDeleting}
          onPress={flow.confirm}
        />
        <Button
          label={flow.resendIn > 0 ? `Send a new code in ${flow.resendIn} s` : 'Send a new code'}
          variant="secondary"
          disabled={isBusy || flow.resendIn > 0}
          onPress={flow.sendCode}
        />
      </View>
    ) : undefined;

  return (
    <Sheet isVisible={isVisible} title="Delete account" onClose={isBusy ? () => {} : onClose} footer={footer}>
      {stage === 'checking' ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Checking your account"
          style={[styles.loading, { backgroundColor: c.raised }]}
        />
      ) : null}

      {stage === 'check_failed' ? (
        <View style={styles.block}>
          <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
            {flow.checkError}
          </Text>
          <Button label="Try again" variant="secondary" onPress={flow.retryCheck} />
        </View>
      ) : null}

      {stage === 'blocked' ? (
        <View style={styles.block}>
          <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
            You can’t delete your account yet
          </Text>
          {flow.blockers.map((blocker) => (
            <Text key={blocker.kind} style={[textStyles.body, { color: c.ink }]}>
              {blocker.message}
            </Text>
          ))}
          <Text style={[textStyles.caption, { color: c.muted }]}>Need help? Contact support from Account › Help and support.</Text>
        </View>
      ) : null}

      {stage === 'explain' ? (
        <View>
          <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
            This cannot be undone
          </Text>
          <View style={styles.groups}>
            {DELETION_GROUPS.map((group) => (
              <View key={group.heading}>
                <Text style={[textStyles.label, { color: c.ink }]} accessibilityRole="header">
                  {group.heading}
                </Text>
                <Text style={[textStyles.body, styles.groupText, { color: c.ink }]}>{group.text}</Text>
              </View>
            ))}
          </View>
          <Text style={[textStyles.caption, styles.final, { color: c.muted }]}>{DELETION_FINAL}</Text>
        </View>
      ) : null}

      {stage === 'code' ? (
        <View style={styles.block}>
          {flow.notice !== '' ? (
            <Text style={[textStyles.body, { color: c.ink }]} accessibilityLiveRegion="polite">
              {flow.notice} Enter it to delete your account. This can’t be undone.
            </Text>
          ) : null}
          <TextField
            label="Code"
            value={flow.code}
            onChangeText={flow.setCode}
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
