import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Field } from '@/features/estate/post/fields';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { RadioRow } from '@/features/ui/RadioRow';
import { Segmented } from '@/features/ui/Segmented';
import { Sheet } from '@/features/ui/Sheet';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { BoardFilters } from './board';
import { REQUIREMENT_TYPE_OPTIONS, typeLabel } from './requirementForm';

const INTENTS: readonly { id: BoardFilters['intent']; label: string }[] = [
  { id: '', label: 'Buy or rent' },
  { id: 'buy', label: 'Buy' },
  { id: 'rent', label: 'Rent' },
];

const KINDS: readonly { value: string; label: string }[] = [{ value: '', label: 'Any kind' }, ...REQUIREMENT_TYPE_OPTIONS];

interface BoardFilterBarProps {
  filters: BoardFilters;
  onChange: (patch: Partial<BoardFilters>) => void;
}

/** Buy or rent, the city and the kind of property, over the board. */
export function BoardFilterBar({ filters, onChange }: BoardFilterBarProps) {
  const [open, setOpen] = useState<'city' | 'kind' | null>(null);
  const close = () => setOpen(null);

  return (
    <View>
      <Segmented
        options={INTENTS}
        selected={filters.intent}
        onSelect={(intent) => onChange({ intent })}
        accessibilityLabel="Buy or rent"
      />
      <View style={styles.pills}>
        <FilterPill label={filters.city || 'Any city'} hint="Choose a city" onPress={() => setOpen('city')} />
        <FilterPill
          label={filters.propertyType ? typeLabel(filters.propertyType) : 'Any kind'}
          hint="Choose a kind of property"
          onPress={() => setOpen('kind')}
        />
      </View>

      <CitySheet
        // Starts again from the filter in use, also after "Clear filters".
        key={filters.city}
        isVisible={open === 'city'}
        city={filters.city}
        onClose={close}
        onChoose={(city) => {
          close();
          onChange({ city });
        }}
      />
      <Sheet isVisible={open === 'kind'} title="Kind of property" onClose={close}>
        <View accessibilityRole="radiogroup" accessibilityLabel="Kind of property">
          {KINDS.map((kind) => (
            <RadioRow
              key={kind.value}
              label={kind.label}
              isSelected={filters.propertyType === kind.value}
              onSelect={() => {
                close();
                onChange({ propertyType: kind.value });
              }}
            />
          ))}
        </View>
      </Sheet>
    </View>
  );
}

function FilterPill({ label, hint, onPress }: { label: string; hint: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint={hint}
      style={({ pressed }) => [styles.pill, { backgroundColor: c.surface }, pressed && styles.pressed]}
    >
      <Text style={[textStyles.labelStrong, styles.shrink, { color: c.ink }]}>{label}</Text>
      <Icon name="chevronDown" size={20} color={c.ink} />
    </Pressable>
  );
}

interface CitySheetProps {
  isVisible: boolean;
  city: string;
  onClose: () => void;
  onChoose: (city: string) => void;
}

function CitySheet({ isVisible, city, onClose, onChoose }: CitySheetProps) {
  const [draft, setDraft] = useState(city);
  const show = () => onChoose(draft.trim());
  return (
    <Sheet isVisible={isVisible} title="City" onClose={onClose} footer={<Button label="Show requirements" onPress={show} />}>
      <Field
        label="City"
        isOptional
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={show}
        returnKeyType="search"
        autoCapitalize="words"
        hint="Leave it empty for every city."
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  pills: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    minHeight: minTouch,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
  shrink: { flexShrink: 1 },
  pressed: { opacity: 0.75 },
});
