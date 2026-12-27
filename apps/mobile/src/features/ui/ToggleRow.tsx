import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { standardEase, useReduceMotion } from '@/lib/motion';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface ToggleRowProps {
  label: string;
  /** A second line in small grey print: "On for this phone". */
  detail?: string;
  isOn: boolean;
  onChange: (isOn: boolean) => void;
  /** While the change is being saved, or when it cannot be changed. */
  isDisabled?: boolean;
  accessibilityHint?: string;
}

const TRAVEL = 20;
const MOVE_MS = 200;

/** A setting that is on or off at once (SPEC 4.9). The whole row is the switch. */
export function ToggleRow({
  label,
  detail,
  isOn,
  onChange,
  isDisabled = false,
  accessibilityHint,
}: ToggleRowProps) {
  const c = useColors();
  const isReduced = useReduceMotion();
  const [offset] = useState(() => new Animated.Value(isOn ? TRAVEL : 0));

  useEffect(() => {
    const move = Animated.timing(offset, {
      toValue: isOn ? TRAVEL : 0,
      duration: isReduced ? 0 : MOVE_MS,
      easing: standardEase,
      useNativeDriver: true,
    });
    move.start();
    return () => move.stop();
  }, [offset, isOn, isReduced]);

  return (
    <Pressable
      onPress={() => onChange(!isOn)}
      disabled={isDisabled}
      accessibilityRole="switch"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ checked: isOn, disabled: isDisabled }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: isDisabled ? c.muted : c.ink }]}>{label}</Text>
        {detail ? <Text style={[textStyles.caption, { color: c.muted }]}>{detail}</Text> : null}
      </View>
      <View
        style={[
          styles.track,
          { backgroundColor: isOn ? c.accent : c.controlLine },
          isDisabled && styles.off,
        ]}
      >
        <Animated.View
          style={[styles.thumb, { backgroundColor: c.page, transform: [{ translateX: offset }] }]}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 60, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 14 },
  words: { flex: 1 },
  track: { width: 52, height: 32, padding: 4, borderRadius: radius.pill },
  thumb: { width: 24, height: 24, borderRadius: radius.pill },
  off: { opacity: 0.5 },
  pressed: { opacity: 0.75 },
});
