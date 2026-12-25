import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CutOut } from '@/features/ui/CutOut';
import { Icon } from '@/features/ui/Icon';
import { SearchPill } from '@/features/ui/SearchPill';
import { displayMaxScale, pageEdge, radius, scale, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { tradePlural } from './providerDisplay';
import { HOME_LINKS } from './tradeLayout';

interface ServicesHeroProps {
  onSearch: () => void;
  onTrade: (trade: string) => void;
}

/** The green block Services' Home opens with, two people on it and the card of links over its foot. */
export function ServicesHero({ onSearch, onTrade }: ServicesHeroProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  // Two to a row until enlarged text needs the whole width; tighter on the smallest phones.
  const fit = {
    flexBasis: 136 * scale * fontScale,
    paddingLeft: width < 340 ? 10 : 16,
    paddingRight: width < 340 ? 6 : 12,
  };
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  return (
    <View>
      <View style={[styles.green, { backgroundColor: c.services }]}>
        <View style={sides}>
          <Text accessibilityRole="header" style={[textStyles.pageTitle, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale}>
            Find the right person for the job
          </Text>
          <View style={styles.search}>
            <SearchPill onPress={onSearch} placeholder="Search by trade or name" />
          </View>
        </View>
        <View style={styles.people}>
          <View style={styles.engineer}>
            <CutOut name="engineerCut" height={250 * scale} />
          </View>
          <View style={styles.electrician}>
            <CutOut name="electricianCut" height={322 * scale} />
          </View>
        </View>
      </View>
      <View style={sides}>
        <View style={[styles.links, { backgroundColor: c.page }]}>
          {HOME_LINKS.map((trade) => (
            <Pressable
              key={trade}
              onPress={() => onTrade(trade)}
              accessibilityRole="button"
              accessibilityLabel={tradePlural(trade)}
              style={({ pressed }) => [
                styles.link,
                fit,
                { backgroundColor: c.servicesPale },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[textStyles.rowTitle, styles.linkWords, { color: c.ink }]}>
                {tradePlural(trade)}
              </Text>
              <Icon name="chevronRight" size={20} color={c.ink} />
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  green: { overflow: 'hidden', paddingTop: 22 },
  search: { marginTop: 18 },
  people: { height: 290 * scale },
  engineer: { position: 'absolute', right: 2, bottom: 0, width: 202 * scale },
  electrician: { position: 'absolute', left: 6, bottom: -58 * scale, width: 214 * scale },
  links: {
    marginTop: -52,
    padding: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    boxShadow: shadows.card,
  },
  link: {
    flexGrow: 1,
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radius.segment,
    borderCurve: 'continuous',
  },
  linkWords: { flexShrink: 1 },
  pressed: { transform: [{ scale: 0.97 }] },
});
