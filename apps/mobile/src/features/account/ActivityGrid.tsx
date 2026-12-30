import { router, useSegments, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { isCramped } from '@/features/account/layoutRules';
import { ownListPath } from '@/features/navigation/sections';
import { revealsLeft } from '@/features/reveals/revealWords';
import { useRevealedList } from '@/features/reveals/useReveals';
import { Icon, type IconName } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** Leads, Saved, numbers seen and what they need, two by two under My listings. */
export function ActivityGrid({ userId }: { userId: string }) {
  const segments = useSegments();
  const { page } = useRevealedList(userId);
  const left = page ? revealsLeft(page.remaining) : 'Owners you contacted';

  return (
    <View style={styles.grid}>
      <Tile icon="people" title="Leads" detail="People who contacted you" href={ownListPath(segments, '/sell/leads')} isDark />
      <Tile icon="heart" title="Saved" detail="Homes and searches" href="/saved" />
      <Tile icon="phone" title="Numbers seen" detail={left} href="/revealed" />
      <Tile icon="pencil" title="What you need" detail="And who answered" href="/requirements" />
    </View>
  );
}

interface TileProps {
  icon: IconName;
  title: string;
  detail: string;
  href: Href;
  /** The one that means someone is waiting. */
  isDark?: boolean;
}

function Tile({ icon, title, detail, href, isDark = false }: TileProps) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  // One column when a half-width tile would break its words.
  const isHalf = !isCramped(width, fontScale);
  return (
    <Pressable
      onPress={() => router.push(href)}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${detail}`}
      style={({ pressed }) => [
        styles.tile,
        isHalf && styles.half,
        { backgroundColor: isDark ? c.board : c.page },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.circle, { backgroundColor: isDark ? c.action : c.tint }]}>
        <Icon name={icon} color={isDark ? c.onAction : c.ink} />
      </View>
      <View style={styles.foot}>
        <Text style={[textStyles.rowTitle, { color: isDark ? c.onBoard : c.ink }]}>{title}</Text>
        <Text style={[textStyles.note, { color: isDark ? c.onBoard : c.muted }]}>{detail}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '100%', minHeight: 120, padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  // Two a row: a third never fits, and they grow to share what the gap leaves.
  half: { width: 'auto', flexBasis: '40%', flexGrow: 1 },
  circle: { width: 42, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  foot: { marginTop: 'auto', paddingTop: 12, gap: 1 },
  pressed: { transform: [{ scale: 0.98 }] },
});
