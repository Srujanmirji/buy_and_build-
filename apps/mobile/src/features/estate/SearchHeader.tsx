import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { Segmented } from '@/features/ui/Segmented';
import { fonts, pageEdge, radius, scale, shadows, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { BarButton } from './BarButton';
import { LISTING_DEALS, dealOf, dealSearch, type ListingDeal } from './deals';
import type { ListingPurpose } from './estate.client';
import { filterLabels } from './filterLabels';
import { SaveSearchButton } from './SaveSearchButton';
import { webSearchUrl } from './savedSearch';
import { MAX_SEARCH_TEXT, type SearchFilters } from './searchFilters';
import { SORT_LABELS, SORT_SHORT } from './SortSheet';

/** The filter card sits this far up into the tint. */
const LIFT = 28;
/** Tint under the switch, so the card starts 22 below it, as drawn. */
const UNDER = 26;

export interface SearchHeaderProps {
  purpose: ListingPurpose;
  filters: SearchFilters;
  onChange: (purpose: ListingPurpose, filters: SearchFilters) => void;
  onOpenFilters: () => void;
}

/** The top of Search: the words and the deal on the tint, and the filter card over its foot. */
export function SearchHeader({ purpose, filters, onChange, onOpenFilters }: SearchHeaderProps) {
  const deal = dealOf(purpose, filters);
  const [words, setWords] = useState(filters.q);
  const [shownWords, setShownWords] = useState(filters.q);
  // Back or a new link changes the search under the field: show its words.
  if (filters.q !== shownWords) {
    setShownWords(filters.q);
    setWords(filters.q);
  }

  const type = (next: string) => {
    setWords(next);
    // Emptied, the field must not leave the list narrowed by words nobody can see.
    if (next === '' && filters.q !== '') onChange(purpose, { ...filters, q: '' });
  };

  // A new deal starts a fresh search in the same place, as budgets and types differ per deal.
  const chooseDeal = (next: ListingDeal) => {
    const fresh = dealSearch(next, filters.city, filters.q);
    onChange(fresh.purpose, { ...fresh.filters, sort: filters.sort });
  };

  return (
    <View style={styles.above}>
      <ScreenHeader tone="properties" title="Search" top={12} overlap={UNDER}>
        <SearchPill
          value={words}
          onChangeText={type}
          onSubmit={(q) => onChange(purpose, { ...filters, q })}
          placeholder="Locality, project or landmark"
          maxLength={MAX_SEARCH_TEXT}
        />
        <Segmented options={LISTING_DEALS} selected={deal} onSelect={chooseDeal} accessibilityLabel="Deal type" />
      </ScreenHeader>
      <FilterBar
        count={filterLabels(purpose, filters).length}
        hasBedrooms={deal === 'buy' || deal === 'rent'}
        onOpen={onOpenFilters}
      />
    </View>
  );
}

/** Filters, and the two most used of them by name; all three open the Filters page. */
function FilterBar({ count, hasBedrooms, onOpen }: { count: number; hasBedrooms: boolean; onOpen: () => void }) {
  const c = useColors();
  const divider = [styles.divider, { borderColor: c.line }];
  return (
    <View style={[styles.bar, { backgroundColor: c.page }]}>
      <BarButton
        size="bar"
        icon="filter"
        label={count > 0 ? `Filters (${count})` : 'Filters'}
        accessibilityLabel={count > 0 ? `Filters, ${count} applied` : 'Filters'}
        onPress={onOpen}
      />
      <BarButton size="bar" label="Budget" trailingIcon="chevronDown" accessibilityHint="Opens all filters" onPress={onOpen} style={divider} />
      {hasBedrooms ? (
        <BarButton size="bar" label="Bedrooms" trailingIcon="chevronDown" accessibilityHint="Opens all filters" onPress={onOpen} style={divider} />
      ) : null}
    </View>
  );
}

export interface SearchSummaryProps {
  purpose: ListingPurpose;
  filters: SearchFilters;
  /** "16 for sale", or "Loading…". */
  status: string;
  onOpenSort: () => void;
}

/** How many were found, the order, and Save search. */
export function SearchSummary({ purpose, filters, status, onOpenSort }: SearchSummaryProps) {
  const c = useColors();
  // Commercial's count is drawn smaller, so that its longer words stay on the line.
  const isCommercial = dealOf(purpose, filters) === 'commercial';
  const countStyle = isCommercial ? [textStyles.rowTitle, styles.longCount] : textStyles.price;
  // Below the drawn width, the gaps close up too: "16 commercial spaces" is a few points short at 360.
  const isTight = isCommercial && scale < 1;
  // Kept with its search, so it goes when the search changes.
  const url = webSearchUrl(purpose, filters);
  const [note, setNote] = useState({ url: '', text: '' });
  const shownNote = note.url === url ? note.text : '';
  useAnnounce(shownNote);

  return (
    <View style={styles.summary}>
      {/* The two buttons take a second line only when the words do not fit beside them. */}
      <View style={[styles.line, isTight && styles.tightLine]}>
        <Text
          style={[countStyle, styles.status, { color: c.ink }]}
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
        >
          {status}
        </Text>
        <View style={[styles.links, isTight && styles.tightLinks]}>
          <BarButton
            size="line"
            label={SORT_SHORT[filters.sort]}
            trailingIcon="chevronDown"
            accessibilityLabel={`Sort: ${SORT_LABELS[filters.sort].toLowerCase()}`}
            accessibilityHint="Change the order"
            onPress={onOpenSort}
          />
          <SaveSearchButton purpose={purpose} filters={filters} onNote={(text) => setNote({ url, text })} />
        </View>
      </View>
      {shownNote ? (
        <Text style={[textStyles.caption, { color: c.muted }]} accessibilityLiveRegion="polite">
          {shownNote}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Over the results, so the card's shadow falls on them.
  above: { zIndex: 1 },
  bar: {
    marginTop: -LIFT,
    marginHorizontal: pageEdge,
    padding: 2,
    flexDirection: 'row',
    borderRadius: radius.card,
    borderCurve: 'continuous',
    boxShadow: shadows.card,
  },
  divider: { borderLeftWidth: 1 },
  summary: { paddingTop: 16, paddingHorizontal: pageEdge, paddingBottom: 6 },
  line: { minHeight: 48, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 },
  status: { flexGrow: 1, flexShrink: 0, maxWidth: '100%' },
  longCount: { fontFamily: fonts.headingBlack, letterSpacing: -0.48 },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, maxWidth: '100%' },
  tightLine: { columnGap: 4 },
  tightLinks: { columnGap: 6 },
});
