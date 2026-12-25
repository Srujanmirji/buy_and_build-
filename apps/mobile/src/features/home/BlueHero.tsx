import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MAX_SEARCH_TEXT } from '@/features/estate/searchFilters';
import { SearchPill } from '@/features/ui/SearchPill';
import { displayMaxScale, minTouch, pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { HOME_DEALS, type HomeDeal } from './homeDeals';

export interface BlueHeroProps {
  title: string;
  /** The navy chip: Buy on Home itself, Projects while the new projects show. */
  selected: HomeDeal;
  onDeal: (deal: HomeDeal) => void;
  onSearch: (words: string) => void;
  /** Edge to edge under the search: the featured home's photo, or a state. */
  children?: ReactNode;
}

/** The blue block Home opens with: the headline, the five chips and search. */
export function BlueHero({ title, selected, onDeal, onSearch, children }: BlueHeroProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [words, setWords] = useState('');

  return (
    <View style={{ backgroundColor: c.properties }}>
      <View style={[styles.top, { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }]}>
        <Text accessibilityRole="header" style={[textStyles.pageTitle, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale}>
          {title}
        </Text>
        <View style={styles.chips}>
          {HOME_DEALS.map((deal) => {
            const isSelected = deal.id === selected;
            return (
              <Pressable
                key={deal.id}
                onPress={() => onDeal(deal.id)}
                accessibilityRole="button"
                accessibilityLabel={deal.label}
                accessibilityState={{ selected: isSelected }}
                style={({ pressed }) => [styles.chip, { backgroundColor: isSelected ? c.ink : c.page }, pressed && styles.pressed]}
              >
                <Text style={[textStyles.labelSmall, { color: isSelected ? c.onInk : c.ink }]}>{deal.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.search}>
          <SearchPill
            value={words}
            onChangeText={setWords}
            placeholder="Locality, project or landmark"
            maxLength={MAX_SEARCH_TEXT}
            onSubmit={onSearch}
          />
        </View>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { paddingTop: 22 },
  chips: { marginTop: 18, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    flexGrow: 1,
    flexBasis: 'auto',
    minHeight: minTouch,
    minWidth: minTouch,
    // Five fit one line down to 360 wide only with the sides drawn in.
    paddingHorizontal: scale < 1 ? 4 : 8,
    paddingVertical: 8,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  search: { marginTop: 12 },
  pressed: { transform: [{ scale: 0.97 }] },
});
