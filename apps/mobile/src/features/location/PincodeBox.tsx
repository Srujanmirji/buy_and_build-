import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { TextField } from '@/features/ui/TextField';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useLocation } from './locationStore';

interface PincodeBoxProps {
  /** Left out where the page's own header asks: the box is then white. */
  title?: string;
  /** What the pincode decides here. */
  note: string;
  /** "Show prices". */
  action: string;
}

/** Asks for the pincode in the page itself, where there is none yet. */
export function PincodeBox({ title, note, action }: PincodeBoxProps) {
  const { setPincode } = useLocation();
  const c = useColors();
  const [draft, setDraft] = useState('');
  const isReady = /^[1-9][0-9]{5}$/.test(draft);
  const save = () => isReady && setPincode(draft);

  return (
    <View style={[styles.box, { backgroundColor: title ? c.tint : c.page }]}>
      <View style={styles.words}>
        {title ? (
          <Text accessibilityRole="header" style={[textStyles.heading, { color: c.ink }]}>
            {title}
          </Text>
        ) : null}
        <Text style={[textStyles.body, { color: c.ink }]}>{note}</Text>
      </View>
      <TextField
        label="Pincode"
        value={draft}
        onChangeText={(text) => setDraft(text.replace(/\D/g, ''))}
        keyboardType="number-pad"
        maxLength={6}
        placeholder="6 numbers"
        returnKeyType="done"
        onSubmitEditing={save}
      />
      <Button label={action} onPress={save} disabled={!isReady} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { padding: 14, gap: 12, borderRadius: radius.card, borderCurve: 'continuous' },
  words: { gap: 4 },
});
