import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PincodeSheet } from '@/features/marketplace/PincodeSheet';
import { Button } from '@/features/ui/Button';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface PincodeBoxProps {
  /** Left out where the page's own header asks: the box is then white. */
  title?: string;
  /** What the pincode decides here. */
  note: string;
}

/**
 * Asks for the pincode in the page itself, where there is none yet. It is typed
 * in the sheet, which stays above the keyboard; a field here sat behind it.
 */
export function PincodeBox({ title, note }: PincodeBoxProps) {
  const c = useColors();
  const [isPicking, setPicking] = useState(false);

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
      <Button label="Enter your pincode" onPress={() => setPicking(true)} />
      <PincodeSheet isVisible={isPicking} onClose={() => setPicking(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { padding: 14, gap: 12, borderRadius: radius.card, borderCurve: 'continuous' },
  words: { gap: 4 },
});
