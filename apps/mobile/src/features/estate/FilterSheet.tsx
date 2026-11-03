import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { ListingPurpose } from './estate.client';
import { PROPERTY_TYPES } from './listingDisplay';
import {
  BUDGETS,
  EMPTY_FILTERS,
  toggled,
  type SearchFilters,
  type SortOrder,
} from './searchFilters';

const BEDROOMS = [
  { id: '0', label: '1 RK' },
  { id: '1', label: '1 BHK' },
  { id: '2', label: '2 BHK' },
  { id: '3', label: '3 BHK' },
  { id: '4', label: '4+ BHK' },
];

const FURNISHING = [
  { id: 'unfurnished', label: 'Unfurnished' },
  { id: 'semi_furnished', label: 'Semi-furnished' },
  { id: 'fully_furnished', label: 'Fully furnished' },
] as const;

const SORTS: readonly { id: SortOrder; label: string }[] = [
  { id: 'recent', label: 'Newest' },
  { id: 'price_low_high', label: 'Price: low to high' },
  { id: 'price_high_low', label: 'Price: high to low' },
];

/**
 * The filters, in a sheet. Edits are a draft until "Show results", so typing
 * a city does not run a search per letter and Cancel really cancels.
 */
export function FilterSheet({
  purpose,
  filters,
  onApply,
  onClose,
}: {
  purpose: ListingPurpose;
  filters: SearchFilters;
  onApply: (next: SearchFilters) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(filters);
  const set = <K extends keyof SearchFilters>(key: K, value: SearchFilters[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.sheet}>
        <View style={styles.bar}>
          <Pressable onPress={onClose} style={styles.barButton} accessibilityRole="button">
            <Text style={styles.barText}>Cancel</Text>
          </Pressable>
          <Text style={styles.heading} accessibilityRole="header">
            Filters
          </Text>
          <Pressable
            onPress={() => setDraft(EMPTY_FILTERS)}
            style={styles.barButton}
            accessibilityRole="button"
          >
            <Text style={styles.barText}>Clear all</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={styles.label} nativeID="city-label">
            City
          </Text>
          <TextInput
            value={draft.city}
            onChangeText={(city) => set('city', city)}
            placeholder="Any city"
            style={styles.input}
            autoCapitalize="words"
            autoCorrect={false}
            returnKeyType="done"
            accessibilityLabelledBy="city-label"
            accessibilityLabel="City"
          />

          <Chips
            label="Budget"
            options={BUDGETS[purpose]}
            isOn={(id) => draft.budget === id}
            onToggle={(id) => set('budget', draft.budget === id ? '' : id)}
          />
          <Chips
            label="Property type"
            options={PROPERTY_TYPES}
            isOn={(id) => draft.propertyTypes.includes(id)}
            onToggle={(id) => set('propertyTypes', toggled(draft.propertyTypes, id))}
          />
          <Chips
            label="Bedrooms"
            options={BEDROOMS}
            isOn={(id) => draft.bedrooms.includes(id)}
            onToggle={(id) => set('bedrooms', toggled(draft.bedrooms, id))}
          />
          <Chips
            label="Furnishing"
            options={FURNISHING}
            isOn={(id) => draft.furnishing.includes(id)}
            onToggle={(id) => set('furnishing', toggled(draft.furnishing, id))}
          />

          <Toggle
            label="Owners only"
            hint="Leave out agents and builders."
            value={draft.isOwnerOnly}
            onChange={(value) => set('isOwnerOnly', value)}
          />
          <Toggle
            label="Verified sellers only"
            hint="Owners who checked their ID, and agents our team approved."
            value={draft.isVerifiedOnly}
            onChange={(value) => set('isVerifiedOnly', value)}
          />

          <Chips
            label="Sort by"
            options={SORTS}
            isOn={(id) => draft.sort === id}
            onToggle={(id) => set('sort', id)}
          />
        </ScrollView>

        <Pressable
          onPress={() => onApply(draft)}
          style={({ pressed }) => [styles.apply, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.applyText}>Show results</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

function Chips<T extends string>({
  label,
  options,
  isOn,
  onToggle,
}: {
  label: string;
  options: readonly { id: T; label: string }[];
  isOn: (id: T) => boolean;
  onToggle: (id: T) => void;
}) {
  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.chips}>
        {options.map((option) => {
          const on = isOn(option.id);
          return (
            <Pressable
              key={option.id}
              onPress={() => onToggle(option.id)}
              style={[styles.chip, on && styles.chipOn]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Toggle({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.toggle}>
      <View style={styles.toggleText}>
        <Text style={styles.toggleLabel}>{label}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: '#f8fafc' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#fff',
  },
  barButton: { minHeight: 44, minWidth: 44, paddingHorizontal: 12, justifyContent: 'center' },
  barText: { fontSize: 15, fontWeight: '600', color: '#0f172a' },
  heading: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  body: { padding: 20, paddingBottom: 32, gap: 18 },
  group: { gap: 8 },
  label: { fontSize: 11, fontWeight: '700', color: '#64748b', textTransform: 'uppercase' },
  input: {
    minHeight: 44,
    marginTop: -10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 15,
    color: '#0f172a',
    backgroundColor: '#fff',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#fff',
  },
  chipOn: { backgroundColor: '#0f172a', borderColor: '#0f172a' },
  chipText: { fontSize: 13, fontWeight: '600', color: '#0f172a' },
  chipTextOn: { color: '#fff' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  toggleText: { flex: 1, gap: 2 },
  toggleLabel: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  hint: { fontSize: 12, color: '#64748b' },
  apply: {
    margin: 20,
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0f172a',
  },
  pressed: { opacity: 0.8 },
  applyText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
