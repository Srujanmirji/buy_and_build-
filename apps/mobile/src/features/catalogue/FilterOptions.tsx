import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Chip } from '@/features/ui/Chip';
import { TextField } from '@/features/ui/TextField';
import { TextLink } from '@/features/ui/TextLink';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** Shown before "Show all": a long list of brands would bury what is under it. */
const SHOWN = 8;

export interface FilterOption {
  id: string;
  name: string;
  count: number;
}

interface FilterOptionsProps {
  /** Said by a screen reader before each choice: "Brand". */
  question: string;
  options: readonly FilterOption[];
  chosen: readonly string[];
  onToggle: (id: string) => void;
  /** What an empty list says. */
  none: string;
  /** A search over a long list: "Search brands". */
  searchLabel?: string;
}

/** Chips to tick, each with how many products it would show: brands, sellers, types. */
export function FilterOptions({
  question,
  options,
  chosen,
  onToggle,
  none,
  searchLabel,
}: FilterOptionsProps) {
  const c = useColors();
  const [words, setWords] = useState('');
  const [isAll, setAll] = useState(false);
  const term = words.trim().toLowerCase();
  const matching = term
    ? options.filter((option) => option.name.toLowerCase().includes(term))
    : options;
  // A ticked one stays on screen past the cut.
  const shown =
    isAll || term
      ? matching
      : matching.filter((option, index) => index < SHOWN || chosen.includes(option.id));
  const isLong = options.length > SHOWN;

  return (
    <View style={styles.block}>
      {isLong && searchLabel ? (
        <TextField label={searchLabel} value={words} onChangeText={setWords} autoCorrect={false} />
      ) : null}
      {shown.length === 0 ? (
        <Text style={[textStyles.bodySmall, { color: c.muted }]}>
          {term ? `Nothing matches "${words.trim()}".` : none}
        </Text>
      ) : (
        <View style={styles.chips} role="group" accessibilityLabel={question}>
          {shown.map((option) => (
            <Chip
              key={option.id}
              role="checkbox"
              label={`${option.name} (${option.count.toLocaleString('en-IN')})`}
              accessibilityLabel={`${question}: ${option.name}, ${option.count.toLocaleString('en-IN')}`}
              isSelected={chosen.includes(option.id)}
              onPress={() => onToggle(option.id)}
            />
          ))}
        </View>
      )}
      {isLong && !term ? (
        <TextLink
          label={isAll ? 'Show fewer' : `Show all ${options.length}`}
          onPress={() => setAll((open) => !open)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
