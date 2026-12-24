import { useState } from 'react';
import { router, useSegments } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Chip } from '@/features/ui/Chip';
import { Icon } from '@/features/ui/Icon';
import { SearchPill } from '@/features/ui/SearchPill';
import { displayMaxScale, pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { ShownCategory } from './categoryList';

/** The server's own limit on search words. */
const MAX_WORDS = 120;
/** How far the tint reaches above an iPhone's list, so that pulling it down shows no white gap. */
const BOUNCE = 600;

interface SearchHeaderProps {
  q: string;
  autoFocus: boolean;
  onSearch: (words: string) => void;
  title: string;
  subtitle?: string;
  chips: readonly ShownCategory[];
  category: string | null;
  /** Empty for "All". */
  onCategory: (slug: string) => void;
  /** Searching wraps the chips; browsing keeps them in one line that scrolls. */
  isSearch: boolean;
}

/** The amber tint over the results: back, the search field, what is shown and the category chips. */
export function SearchHeader(props: SearchHeaderProps) {
  const { title, subtitle, chips, category, onCategory, isSearch } = props;
  const c = useColors();
  const insets = useSafeAreaInsets();
  // iPhone already insets the list below the status bar, so there the tint has to reach up over it.
  const isIos = process.env.EXPO_OS === 'ios';
  const bleed = isIos ? insets.top + BOUNCE : 0;
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const row =
    chips.length > 0 ? (
      <>
        <Chip label="All" isSelected={category === null} onPress={() => onCategory('')} />
        {chips.map((each) => (
          <Chip key={each.slug} label={each.name} isSelected={category === each.slug} onPress={() => onCategory(each.slug)} />
        ))}
      </>
    ) : null;

  return (
    <View style={[styles.header, { backgroundColor: c.materialsPale, marginTop: -bleed, paddingTop: bleed + (isIos ? 0 : insets.top) + 8 }]}>
      <View style={sides}>
        <SearchRow {...props} />
        <Text accessibilityRole="header" maxFontSizeMultiplier={displayMaxScale} style={[textStyles.pageTitle, { color: c.ink }]}>
          {title}
        </Text>
        {subtitle ? <Text style={[textStyles.body, styles.subtitle, { color: c.ink }]}>{subtitle}</Text> : null}
      </View>
      {row && isSearch ? (
        <View style={[styles.wrap, sides]} role="group" accessibilityLabel="Category">
          {row}
        </View>
      ) : null}
      {row && !isSearch ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={styles.scroll}
          contentContainerStyle={[styles.line, sides]}
          accessibilityLabel="Category"
        >
          {row}
        </ScrollView>
      ) : null}
    </View>
  );
}

function SearchRow({ q, autoFocus, onSearch }: SearchHeaderProps) {
  const c = useColors();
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
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/materials'))}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [styles.back, { backgroundColor: c.page }, pressed && styles.pressed]}
        >
          <Icon name="chevronLeft" size={24} color={c.ink} />
        </Pressable>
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
  header: { paddingBottom: 24 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  back: { width: 56, height: 56, borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  pill: { flex: 1 },
  subtitle: { marginTop: 6 },
  wrap: { marginTop: 18, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  scroll: { marginTop: 18 },
  line: { gap: 8 },
  pressed: { transform: [{ scale: 0.97 }] },
});
