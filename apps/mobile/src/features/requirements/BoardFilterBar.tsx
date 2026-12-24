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
  { id: '', label: 'All' },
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

interface FilterPillProps {
  label: string;
  hint: string;
  /** A filter in use is filled navy. */
  isSet: boolean;
  onPress: () => void;
}

function FilterPill({ label, hint, isSet, onPress }: FilterPillProps) {
  const c = useColors();
  const color = isSet ? c.onInk : c.ink;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint={hint}
      accessibilityState={{ selected: isSet }}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: isSet ? c.ink : c.page, borderColor: isSet ? c.ink : c.controlLine },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[textStyles.labelSmall, styles.shrink, { color }]}>{label}</Text>
      <Icon name="chevronDown" size={20} color={color} />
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
    // Half the row each; a long kind takes a row to itself.
    flexGrow: 1,
    flexBasis: 140,
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingLeft: 16,
    paddingRight: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  shrink: { flexShrink: 1 },
  pressed: { opacity: 0.75 },
});
