import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Chip } from '@/features/ui/Chip';
import { Icon } from '@/features/ui/Icon';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { LISTING_DEALS, dealOf, dealSearch, resultCount, type ListingDeal } from './deals';
import type { ListingPurpose } from './estate.client';
import { SaveSearchButton } from './SaveSearchButton';
import { BUDGETS, MAX_SEARCH_TEXT, activeFilterCount, type SearchFilters } from './searchFilters';
import { SORT_LABELS } from './SortSheet';

export interface SearchHeaderProps {
  purpose: ListingPurpose;
  filters: SearchFilters;
  /** The API's total for this search, once it is known. */
  total: number | undefined;
  onChange: (purpose: ListingPurpose, filters: SearchFilters) => void;
  onOpenFilters: () => void;
  onOpenSort: () => void;
}

const BEDROOM_WORD: Record<string, string> = { '0': '1 RK', '4': '4+ BHK' };

/**
 * The top of Search (screen 3): words, deal, quick filters, then the count and
 * order. The quick chips show what is set and all open the filter sheet, as
 * the design draws them.
 *
 * No map button yet: a results map needs map clustering the app doesn't have
 * (logged in DESIGN.md). Projects have no search screen, so the deal chips are
 * the four listing deals.
 */
export function SearchHeader({ purpose, filters, total, onChange, onOpenFilters, onOpenSort }: SearchHeaderProps) {
  const c = useColors();
  const deal = dealOf(purpose, filters);
  const [words, setWords] = useState(filters.q);
  const [shownWords, setShownWords] = useState(filters.q);
  // Back or a new link changes the search under the field: show its words.
  if (filters.q !== shownWords) {
    setShownWords(filters.q);
    setWords(filters.q);
  }
  const [note, setNote] = useState('');
  const count = activeFilterCount(filters);

  // A new deal starts a fresh search in the same place, as budgets and types differ per deal.
  const chooseDeal = (next: ListingDeal) => {
    const fresh = dealSearch(next, filters.city, filters.q);
    onChange(fresh.purpose, { ...fresh.filters, sort: filters.sort });
  };

  const budget = BUDGETS[purpose].find((band) => band.id === filters.budget)?.label;
  const bedrooms = filters.bedrooms.length
    ? [...filters.bedrooms].sort().map((id) => BEDROOM_WORD[id] ?? `${id} BHK`).join(', ')
    : null;

  return (
    <View style={styles.header}>
      <View style={[styles.search, { backgroundColor: c.surfaceDim }]}>
        <Icon name="search" size={18} color={c.muted} />
        <TextInput
          value={words}
          onChangeText={setWords}
          onSubmitEditing={() => onChange(purpose, { ...filters, q: words.trim() })}
          placeholder="Locality, project or landmark"
          placeholderTextColor={c.placeholder}
          accessibilityLabel="Search"
          maxLength={MAX_SEARCH_TEXT}
          returnKeyType="search"
          enterKeyHint="search"
          autoCorrect={false}
          clearButtonMode="while-editing"
          style={[textStyles.body, styles.input, { color: c.ink }]}
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="tablist"
        accessibilityLabel="Deal type"
        contentContainerStyle={styles.chips}
        style={styles.bleed}
      >
        {LISTING_DEALS.map((option) => (
          <Chip
            key={option.id}
            label={option.label}
            isSelected={option.id === deal}
            onPress={() => chooseDeal(option.id)}
          />
        ))}
      </ScrollView>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.bleed}>
        <QuickChip
          label={count > 0 ? `Filters · ${count}` : 'Filters'}
          accessibilityLabel={count > 0 ? `Filters, ${count} applied` : 'Filters'}
          isSet={count > 0}
          icon="filter"
          onPress={onOpenFilters}
        />
        <QuickChip label={budget ?? 'Budget'} isSet={Boolean(budget)} onPress={onOpenFilters} />
        {deal === 'pg' || deal === 'commercial' ? null : (
          <QuickChip label={bedrooms ?? 'Bedrooms'} isSet={Boolean(bedrooms)} onPress={onOpenFilters} />
        )}
        <SaveSearchButton purpose={purpose} filters={filters} onNote={setNote} />
      </ScrollView>
      {note ? (
        <Text style={[textStyles.footnote, { color: c.muted }]} accessibilityLiveRegion="polite">
          {note}
        </Text>
      ) : null}

      <View style={styles.resultRow}>
        <Text style={[textStyles.headline, styles.count, { color: c.ink }]} accessibilityLiveRegion="polite">
          {total === undefined ? '' : resultCount(deal, total)}
        </Text>
        <Pressable onPress={onOpenSort} accessibilityRole="button" accessibilityHint="Change the order" style={styles.sort}>
          <Text style={[textStyles.headline, { color: c.actionText }]}>{SORT_LABELS[filters.sort]}</Text>
          <Icon name="chevronDown" size={14} color={c.actionText} />
        </Pressable>
      </View>
    </View>
  );
}

function QuickChip({
  label,
  accessibilityLabel,
  isSet,
  icon,
  onPress,
}: {
  label: string;
  accessibilityLabel?: string;
  isSet: boolean;
  icon?: 'filter';
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [
        styles.quick,
        { borderColor: isSet ? c.ink : c.border, backgroundColor: isSet ? c.surfaceDim : c.surface },
        pressed && { opacity: 0.75 },
      ]}
    >
      {icon ? <Icon name={icon} size={16} color={c.ink} /> : null}
      <Text style={[textStyles.subheadline, { color: c.ink }]}>{label}</Text>
      {icon ? null : <Icon name="chevronDown" size={14} color={c.ink} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { gap: 12, paddingBottom: 4 },
  search: {
    minHeight: minTouch,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  input: { flex: 1, paddingVertical: 10 },
  chips: { gap: 8, paddingRight: 16, alignItems: 'center' },
  bleed: { marginRight: -16 },
  quick: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: radius.chip,
  },
  resultRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  count: { flexShrink: 1 },
  sort: { minHeight: minTouch, flexDirection: 'row', alignItems: 'center', gap: 4 },
});
