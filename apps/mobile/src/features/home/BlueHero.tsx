import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SectionStrip } from '@/features/navigation/SectionStrip';
import { Chip } from '@/features/ui/Chip';
import { SearchPill } from '@/features/ui/SearchPill';
import { MAX_SEARCH_TEXT } from '@/features/estate/searchFilters';
import { displayMaxScale, pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { HOME_DEALS, type HomeDeal } from './homeDeals';

export interface BlueHeroProps {
  /** Left out among the projects, whose banner is the headline. */
  title?: string;
  detail?: string;
  /** Buy on Home itself, Projects while the new projects show. */
  selected: HomeDeal;
  onDeal: (deal: HomeDeal) => void;
  onSearch: (words: string) => void;
  /** Edge to edge under the title: the featured home, or a state. */
  children?: ReactNode;
}

/** What Home opens with: search, the drawn street, and the headline. The deals show as pills only among the projects; on Home they are its doors. */
export function BlueHero({ title, detail, selected, onDeal, onSearch, children }: BlueHeroProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [words, setWords] = useState('');
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    <View>
      <View style={[styles.search, sides]}>
        <SearchPill
          value={words}
          onChangeText={setWords}
          placeholder="Area, project or landmark"
          maxLength={MAX_SEARCH_TEXT}
          onSubmit={onSearch}
        />
      </View>
      <SectionStrip section="properties" />
      <View style={[styles.words, sides]}>
        {selected === 'projects' ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={[
              styles.chips,
              { marginLeft: -sides.paddingLeft, marginRight: -sides.paddingRight },
            ]}
            contentContainerStyle={[styles.line, sides]}
            accessibilityLabel="Deal type"
          >
            {HOME_DEALS.map((deal) => (
              <Chip
                key={deal.id}
                label={deal.label}
                isSelected={deal.id === selected}
                onPress={() => onDeal(deal.id)}
              />
            ))}
          </ScrollView>
        ) : null}
        {title ? (
          <Text
            accessibilityRole="header"
            style={[textStyles.display, { color: c.ink }]}
            maxFontSizeMultiplier={displayMaxScale}
          >
            {title}
          </Text>
        ) : null}
        {detail ? <Text style={[textStyles.body, { color: c.muted }]}>{detail}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  search: { paddingTop: 14, paddingBottom: 10 },
  words: { paddingTop: 14 },
  chips: { flexGrow: 0, marginBottom: 14 },
  line: { gap: 8 },
});
