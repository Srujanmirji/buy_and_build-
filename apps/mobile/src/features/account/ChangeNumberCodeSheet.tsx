import { StyleSheet, Text, View } from 'react-native';
import { CodeBoxes } from '@/features/auth/CodeBoxes';
import { formatPhone } from '@/features/reveals/contactState';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { PhoneChange } from './usePhoneChange';

export function ChangeNumberCodeSheet({ change }: { change: PhoneChange }) {
  const c = useColors();
  return (
    <Sheet
      isVisible={change.step === 'code'}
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
          <Button label="Change my number" onPress={change.confirm} isLoading={change.isBusy} />
          <Button
            label={
              change.resendIn > 0 ? `Send a new code in ${change.resendIn} s` : 'Send a new code'
            }
            variant="quiet"
            disabled={change.isBusy || change.resendIn > 0}
            onPress={change.sendCode}
          />
        </View>
      }
    >
      <Text
        style={[textStyles.heading, { color: c.ink }]}
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
      >
        {`We sent a code to ${formatPhone(change.e164)}`}
      </Text>
      <Text style={[textStyles.body, styles.explain, { color: c.muted }]}>
        Enter it to move your account to this number.
      </Text>
      <Text style={[textStyles.labelSmall, styles.label, { color: c.ink }]}>6-digit code</Text>
      <CodeBoxes
        code={change.code}
        refused={change.refused}
        onChange={change.setCode}
        onClearRefused={change.clearRefused}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  footer: { gap: 10 },
  explain: { marginTop: 4 },
  label: { marginTop: 20, marginBottom: 8 },
});
