import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { IconRow } from '@/features/account/IconRow';
import { Segmented } from '@/features/ui/Segmented';
import { chooseAppearance, savedAppearance, type AppearanceChoice } from '@/lib/appearance';

const CHOICES: readonly { id: AppearanceChoice; label: string }[] = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'system', label: 'System' },
];
const DETAIL = {
  light: 'Always light',
  dark: 'Always dark',
  system: 'Follows your phone’s setting',
} as const;

/** Light, dark, or whatever the phone is set to. Kept on this phone, for a guest too. */
export function AppearanceRow() {
  const [choice, setChoice] = useState(savedAppearance);
  return (
    <View style={styles.row}>
      <IconRow icon="eye" title="Appearance" detail={DETAIL[choice]} />
      <Segmented
        options={CHOICES}
        selected={choice}
        onSelect={(next) => {
          setChoice(next);
          chooseAppearance(next);
        }}
        accessibilityLabel="Appearance"
        isOnCard
      />
    </View>
  );
}

const styles = StyleSheet.create({ row: { paddingBottom: 10 } });
