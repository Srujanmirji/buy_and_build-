import { useState, type ReactNode } from 'react';
import { router, useSegments } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Chip } from '@/features/ui/Chip';
import { HeaderButton, ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { pageEdge } from '@/lib/theme';
import type { ShownCategory } from './categoryList';
import { toggledType } from './materialFilters';

/** The server's own limit on search words. */
const MAX_WORDS = 120;

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/materials'));

interface SearchHeaderProps {
  q: string;
  autoFocus: boolean;
  onSearch: (words: string) => void;
  chips: readonly ShownCategory[];
  category: string | null;
  /** Empty for "All". */
  onCategory: (slug: string) => void;
}

interface GroupHeaderProps {
  name: string;
  /** "14 products near 580023". */
  note?: string;
  /** The group's own types, OPC and PPC, each with the types inside it. */
  types: readonly { slug: string; name: string; subcategories?: readonly { slug: string }[] }[];
  chosen: readonly string[];
  onTypes: (slugs: string[]) => void;
  onSearch: () => void;
}

/** The bar over one group: its name, a way to search, and its types. */
export function GroupHeader({ name, note, types, chosen, onTypes, onSearch }: GroupHeaderProps) {
  return (
    <ScreenHeader
      leading="back"
      onLeading={goBack}
      title={name}
      subtitle={note}
      right={<HeaderButton icon="search" label="Search materials" onPress={onSearch} />}
    >
      {types.length > 0 ? (
        <ChipLine label="Type">
          <Chip
            label="All"
            isOnHeader
            isSelected={chosen.length === 0}
            onPress={() => onTypes([])}
          />
          {types.map((each) => (
            <Chip
              key={each.slug}
              label={each.name}
              isSelected={chosen.includes(each.slug)}
              isOnHeader
              onPress={() => onTypes(toggledType(chosen, each, each.slug))}
            />
          ))}
        </ChipLine>
      ) : undefined}
    </ScreenHeader>
  );
}

function ChipLine({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.scroll}
      contentContainerStyle={styles.line}
      accessibilityLabel={label}
    >
      {children}
    </ScrollView>
  );
}

/** The bar over the results: back, the search field and the category chips in one line that scrolls. */
export function SearchHeader({ chips, category, onCategory, ...search }: SearchHeaderProps) {
  return (
    <ScreenHeader>
      <SearchRow {...search} />
      {chips.length > 0 ? (
        <ChipLine label="Category">
          <Chip
            label="All"
            isOnHeader
            isSelected={category === null}
            onPress={() => onCategory('')}
          />
          {chips.map((each) => (
            <Chip
              key={each.slug}
              label={each.name}
              isSelected={category === each.slug}
              isOnHeader
              onPress={() => onCategory(each.slug)}
            />
          ))}
        </ChipLine>
      ) : null}
    </ScreenHeader>
  );
}

function SearchRow({
  q,
  autoFocus,
  onSearch,
}: Pick<SearchHeaderProps, 'q' | 'autoFocus' | 'onSearch'>) {
  // The Search tab opens here, so there is nothing to go back to.
  const isTab = (useSegments() as string[]).includes('(find)');
  const [words, setWords] = useState(q);
  // Follows a search changed elsewhere ("Show everything"). Not a key: that would close the keyboard mid-edit.
  const [seen, setSeen] = useState(q);
  if (seen !== q) {
    setSeen(q);
    setWords(q);
  }

  return (
    <View style={styles.bar}>
      {isTab ? null : (
        <View style={styles.back}>
          <HeaderButton icon="chevronLeft" label="Back" onPress={goBack} />
        </View>
      )}
      <View style={styles.pill}>
        <SearchPill
          value={words}
          onChangeText={(next) => {
            setWords(next);
            if (next === '' && q !== '') onSearch('');
          }}
          onSubmit={onSearch}
          placeholder="Product, brand or code"
          maxLength={MAX_WORDS}
          autoFocus={autoFocus}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  // Pulled out so the arrow, not the space around it, lines up with the chips.
  back: { marginLeft: -12 },
  pill: { flex: 1 },
  // Out to the edges of the bar, which pads its contents.
  scroll: { marginHorizontal: -pageEdge },
  line: { gap: 8, paddingHorizontal: pageEdge },
});
