import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { displayMaxScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const REASONS = ['Contact owners', 'Save homes', 'Post a property'];

/** Account, signed out: what an account is for, and the way in. */
export function AccountGuest({ title, message, onSignIn }: { title: string; message: string; onSignIn: () => void }) {
  const c = useColors();
  return (
    <View>
      <Text style={[textStyles.display, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[textStyles.body, styles.message, { color: c.inkSoft }]}>{message}</Text>
      <View style={styles.action}>
        <Button label="Sign in" onPress={onSignIn} />
      </View>
      <View style={styles.reasons}>
        <SectionTitle title="With an account you can" variant="group" />
        <View style={styles.list}>
          {REASONS.map((reason) => (
            <Text key={reason} style={[textStyles.titleLight, { color: c.inkSoft }]}>
              {reason}
            </Text>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  message: { marginTop: 16 },
  action: { marginTop: 28 },
  reasons: { marginTop: 48 },
  list: { marginTop: 12, gap: 12 },
});
