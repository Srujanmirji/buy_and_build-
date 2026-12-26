import { StyleSheet, View } from 'react-native';
import { Chip } from '@/features/ui/Chip';
import type { Kind } from './catalogue';

interface KindChipsProps {
  kinds: readonly Kind[];
  isOn: (slug: string) => boolean;
  onPress: (slug: string) => void;
  /** One answer, or as many as fit. */
  role: 'radio' | 'checkbox';
}

/** Kinds of work to choose from, as pills that wrap. */
export function KindChips({ kinds, isOn, onPress, role }: KindChipsProps) {
  return (
    <View style={styles.chips}>
      {kinds.map((kind) => (
        <Chip
          key={kind.slug}
          label={kind.label}
          role={role}
          isSelected={isOn(kind.slug)}
          onPress={() => onPress(kind.slug)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
