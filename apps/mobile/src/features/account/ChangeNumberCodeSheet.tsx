import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { CodeBoxes } from '@/features/auth/CodeBoxes';
import { formatPhone } from '@/features/reveals/contactState';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { TextLink } from '@/features/ui/TextLink';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { codeStepWords } from './phoneChange';
import type { PhoneChange } from './usePhoneChange';

export function ChangeNumberCodeSheet({ change }: { change: PhoneChange }) {
  const c = useColors();
  const step = change.step === 'current' ? 'current' : 'new';
  const words = codeStepWords(step, formatPhone(change.target));
  const isBusy = change.isSending || change.isConfirming;
  return (
    <Sheet
      isVisible={change.step === 'current' || change.step === 'new'}
      title="Change your number"
      onClose={change.closeCode}
      footer={
        <View style={styles.footer}>
          {change.error !== '' ? (
            <Text
              style={[textStyles.body, { color: c.danger }]}
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
            >
              {change.error}
            </Text>
          ) : null}
          <Button
            label={words.button}
            onPress={change.confirm}
            disabled={change.isSending}
            isLoading={change.isConfirming}
          />
        </View>
      }
    >
      <Text style={[textStyles.labelSmall, { color: c.muted }]}>{words.count}</Text>
      <Text
        style={[textStyles.heading, { color: c.ink }]}
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
      >
        {words.heading}
      </Text>
      <Text style={[textStyles.body, styles.explain, { color: c.muted }]}>{words.explain}</Text>
      <Text style={[textStyles.labelSmall, styles.label, { color: c.ink }]}>6-digit code</Text>
      <CodeBoxes
        key={step}
        code={change.code}
        refused={change.refused}
        onChange={change.setCode}
        onClearRefused={change.clearRefused}
      />
      {/* Not pinned with the button above: with the keyboard up they would leave the boxes no room. */}
      <View style={styles.resend}>
        <Button
          label={
            change.resendIn > 0 ? `Send a new code in ${change.resendIn} s` : 'Send a new code'
          }
          variant="secondary"
          disabled={isBusy || change.resendIn > 0}
          isLoading={change.isSending}
          onPress={change.resend}
        />
        {change.remaining > 0 ? (
          <Text style={[textStyles.note, styles.centre, { color: c.muted }]}>
            {`${change.remaining} ${change.remaining === 1 ? 'code' : 'codes'} left before a pause`}
          </Text>
        ) : null}
      </View>
      {step === 'current' ? (
        <View style={styles.lost}>
          <TextLink
            label="No longer have this number? Contact support"
            variant="low"
            onPress={() => {
              // The sheet stays while an answer is on its way, and would cover the page.
              if (isBusy) return;
              change.closeCode();
              router.push('/support');
            }}
          />
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  footer: { gap: 10 },
  resend: { marginTop: 20, gap: 10 },
  explain: { marginTop: 4 },
  centre: { textAlign: 'center' },
  lost: { marginTop: 12, alignSelf: 'flex-start' },
  label: { marginTop: 20, marginBottom: 8 },
});
