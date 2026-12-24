import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { colors, fonts, minTouch, radius } from '@/lib/theme';
import { useLocation } from './locationStore';

/** Six digits and their spacing at normal text size. */
const INPUT_WIDTH = 110;

/** The buyer's pincode, shown and changed in place, with what it decides on this screen (`note`). */
export function PincodeBox({ label, inputLabel, note }: { label: string; inputLabel: string; note: string }) {
  const { pincode, setPincode } = useLocation();
  const { fontScale } = useWindowDimensions();
  const [draft, setDraft] = useState(pincode ?? '');

  const isReady = /^[1-9][0-9]{5}$/.test(draft);

  return (
    <View style={styles.box}>
      {/* With large text the input moves to its own line rather than hiding half the pincode. */}
      <View style={styles.row}>
        <Text style={styles.label}>{label}</Text>
        <TextInput
          style={[styles.input, { minWidth: INPUT_WIDTH * fontScale }]}
          value={draft}
          onChangeText={(text) => setDraft(text.replace(/\D/g, '').slice(0, 6))}
          onBlur={() => isReady && setPincode(draft)}
          placeholderTextColor={colors.muted}
          placeholder="580020"
          keyboardType="number-pad"
          maxLength={6}
          accessibilityLabel={inputLabel}
        />
        <Pressable
          onPress={() => setPincode(isReady ? draft : null)}
          disabled={!isReady && pincode === null}
          accessibilityRole="button"
          style={styles.action}
        >
          <Text style={styles.actionText}>{isReady ? 'Show' : 'Clear'}</Text>
        </Pressable>
      </View>
      <Text style={styles.note}>{note}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 6,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  label: { fontSize: 11, fontFamily: fonts.bold, color: colors.muted, textTransform: 'uppercase' },
  input: {
    flex: 1,
    borderColor: colors.control,
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 15, fontFamily: fonts.regular,
    letterSpacing: 2,
    color: colors.ink,
  },
  action: { minHeight: minTouch, justifyContent: 'center' },
  actionText: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
  note: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted },
});
