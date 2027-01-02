import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { BuilderMark } from './BuilderMark';
import { builderPath } from './builderSearch';
import { useBuilderPages } from './useBuilders';

const CARD = 160;

/** The first few builders of the city, in a row to swipe through; "See all" opens their list. `bleed` is the page's side padding. */
export function BrowseBuilders({ city, bleed }: { city: string; bleed: { left: number; right: number } }) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  // Wider with the text, so a long word in a name is not split.
  const cardWidth = Math.min(CARD * scale * Math.max(fontScale, 1), width - bleed.left - bleed.right);
  const builders = useBuilderPages({ q: '', city, isVerifiedOnly: false });
  return (
    <View style={styles.section}>
      {/* The way to the full list stays whatever this answer is. */}
      <SectionTitle
        title="Browse by builder"
        action={{ accessibilityLabel: 'See all builders', onPress: () => router.push('/builders') }}
      />
      {builders.isPending ? (
        <LoadingSkeleton label="Loading builders" variant="row" count={1} />
      ) : !builders.data ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="polite">
          <Text style={[textStyles.body, { color: c.ink }]}>Couldn’t load builders.</Text>
          <TextLink label="Try again" variant="strong" onPress={() => void builders.refetch()} />
        </View>
      ) : builders.data.items.length === 0 ? (
        <Text style={[textStyles.body, { color: c.muted }]}>
          {city ? `No builders listed in ${city} yet.` : 'No builders listed yet.'}
        </Text>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginLeft: -bleed.left, marginRight: -bleed.right }}
          contentContainerStyle={[styles.row, { paddingLeft: bleed.left, paddingRight: bleed.right }]}
        >
          {builders.data.items.map(({ slug, name, logoUrl, projectCount }) => {
            const count = `${projectCount} ${projectCount === 1 ? 'project' : 'projects'}`;
            return (
              <Pressable
                key={slug}
                onPress={() => router.push(builderPath(slug))}
                accessibilityRole="button"
                accessibilityLabel={`${name}, ${count}`}
                style={({ pressed }) => [styles.card, { width: cardWidth, backgroundColor: c.page }, pressed && styles.pressed]}
              >
                <BuilderMark name={name} logoUrl={logoUrl} size={44} fill={c.tint} />
                <Text style={[textStyles.rowTitle, styles.name, { color: c.ink }]}>{name}</Text>
                <Text style={[textStyles.note, { color: c.muted }]}>{count}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 6 },
  row: { gap: 10 },
  card: { padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  name: { marginTop: 10 },
  pressed: { opacity: 0.75 },
});
