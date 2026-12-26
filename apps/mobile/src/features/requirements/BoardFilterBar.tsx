import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Field } from '@/features/estate/post/fields';
import { RadioList } from '@/features/reveals/CardParts';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { Icon } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import { minTouch, pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { BoardFilters } from './board';
import { REQUIREMENT_TYPE_OPTIONS, typeLabel } from './requirementForm';

const INTENTS: readonly { id: BoardFilters['intent']; label: string }[] = [
  { id: '', label: 'All' },
  { id: 'buy', label: 'Buy' },
  { id: 'rent', label: 'Rent' },
];

const KINDS: readonly { id: string; label: string }[] = [
  { id: '', label: 'Any kind' },
  ...REQUIREMENT_TYPE_OPTIONS.map(({ value, label }) => ({ id: value, label })),
];

interface BoardFilterBarProps {
  filters: BoardFilters;
  onChange: (patch: Partial<BoardFilters>) => void;
}

/** Buy or rent, the city and the kind of property, over the board. */
export function BoardFilterBar({ filters, onChange }: BoardFilterBarProps) {
  const c = useColors();
  const [open, setOpen] = useState<'city' | 'kind' | null>(null);
  const close = () => setOpen(null);

  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={styles.bar}
        contentContainerStyle={styles.pills}
      >
        {INTENTS.map(({ id, label }) => (
          <Chip
            key={id}
            label={label}
            isSelected={filters.intent === id}
            accessibilityLabel={id === '' ? 'Buy and rent' : label}
            onPress={() => onChange({ intent: id })}
          />
        ))}
        <FilterPill
          label={filters.city || 'Any city'}
          isSet={filters.city !== ''}
          hint="Choose a city"
          onPress={() => setOpen('city')}
        />
        <FilterPill
          label={filters.propertyType ? typeLabel(filters.propertyType) : 'Any kind'}
          isSet={filters.propertyType !== ''}
          hint="Choose a kind of property"
          onPress={() => setOpen('kind')}
        />
      </ScrollView>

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
        <View style={[styles.card, { backgroundColor: c.page }]}>
          <RadioList
            question="Kind of property"
            options={KINDS}
            selected={filters.propertyType}
            onSelect={(propertyType) => {
              close();
              onChange({ propertyType });
            }}
          />
        </View>
      </Sheet>
    </View>
  );
}

interface FilterPillProps {
  label: string;
  hint: string;
  isSet: boolean;
  onPress: () => void;
}

function FilterPill({ label, hint, isSet, onPress }: FilterPillProps) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint={hint}
      accessibilityState={{ selected: isSet }}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: isSet ? c.tint : c.page, borderColor: isSet ? c.accent : c.controlLine },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[textStyles.labelSmall, { color: c.ink }]}>{label}</Text>
      <Icon name="chevronDown" size={18} color={c.ink} />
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
  // Out to both edges of the screen, so the row is cut by it and not by the margin.
  bar: { flexGrow: 0, marginHorizontal: -pageEdge },
  pills: { gap: 8, paddingHorizontal: pageEdge },
  pill: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderWidth: 1.5,
    borderRadius: radius.pill,
  },
  card: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: radius.card, borderCurve: 'continuous' },
  pressed: { opacity: 0.75 },
});
