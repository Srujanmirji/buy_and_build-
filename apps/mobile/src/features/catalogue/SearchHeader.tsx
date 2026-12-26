import { useState } from 'react';
import { router, useSegments } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Chip } from '@/features/ui/Chip';
import { HeaderButton, ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { pageEdge } from '@/lib/theme';
import type { ShownCategory } from './categoryList';

/** The server's own limit on search words. */
const MAX_WORDS = 120;

interface SearchHeaderProps {
  q: string;
  autoFocus: boolean;
  onSearch: (words: string) => void;
  chips: readonly ShownCategory[];
  category: string | null;
  /** Empty for "All". */
  onCategory: (slug: string) => void;
}

/** The bar over the results: back, the search field and the category chips in one line that scrolls. */
export function SearchHeader({ chips, category, onCategory, ...search }: SearchHeaderProps) {
  return (
    <ScreenHeader>
      <SearchRow {...search} />
      {chips.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={styles.scroll}
          contentContainerStyle={styles.line}
          accessibilityLabel="Category"
        >
          <Chip label="All" isSelected={category === null} onPress={() => onCategory('')} />
          {chips.map((each) => (
            <Chip key={each.slug} label={each.name} isSelected={category === each.slug} onPress={() => onCategory(each.slug)} />
          ))}
        </ScrollView>
      ) : null}
    </ScreenHeader>
  );
}

function SearchRow({ q, autoFocus, onSearch }: Pick<SearchHeaderProps, 'q' | 'autoFocus' | 'onSearch'>) {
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
          <HeaderButton icon="chevronLeft" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/materials'))} />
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
