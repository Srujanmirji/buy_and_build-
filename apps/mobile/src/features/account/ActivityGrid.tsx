import { router, useSegments, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { isCramped } from '@/features/account/layoutRules';
import { ownListPath } from '@/features/navigation/sections';
import { useRevealedList } from '@/features/reveals/useReveals';
import { Icon, type IconName } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** Leads, Saved, requirements, interests and revealed numbers, under My listings. */
export function ActivityGrid({ userId, hasInterests }: { userId: string; hasInterests: boolean }) {
  const segments = useSegments();
  const { page } = useRevealedList(userId);
  const left = page ? `${page.remaining} of ${page.quota} free ones left` : 'Owners you contacted';

  const { width, fontScale } = useWindowDimensions();
  // One column when a half-width tile would break its words.
  const isHalf = !isCramped(width, fontScale);
  const saved = (
    <Tile icon="heart" title="Saved" detail="Homes and searches" href="/saved" isHalf={isHalf} />
  );
  const wanted = (
    <Tile
      icon="document"
      title="My requirements"
      detail="What you want to find"
      href="/requirements"
      isHalf={isHalf}
    />
  );

  return (
    <View style={styles.grid}>
      <View style={isHalf ? styles.row : styles.stack}>
        <Leads isHalf={isHalf} />
        <View style={[styles.stack, isHalf && styles.half]}>
          {saved}
          {wanted}
        </View>
      </View>
      <View style={isHalf ? styles.row : styles.stack}>
        {hasInterests ? (
          <Tile
            icon="star"
            title="Service interests"
            detail="Businesses you liked"
            href={ownListPath(segments, '/interests')}
            isHalf={isHalf}
          />
        ) : null}
        <Tile
          icon="phone"
          title="Numbers revealed"
          detail={left}
          href="/revealed"
          isHalf={isHalf}
          isPale
        />
      </View>
    </View>
  );
}

/** The tall navy tile: the one that means someone is waiting. */
function Leads({ isHalf }: { isHalf: boolean }) {
  const c = useColors();
  const segments = useSegments();
  return (
    <Pressable
      onPress={() => router.push(ownListPath(segments, '/sell/leads'))}
      accessibilityRole="button"
      accessibilityLabel="Leads, People who asked for your number"
      style={({ pressed }) => [
        styles.tile,
        isHalf && styles.half,
        { backgroundColor: c.ink, borderColor: c.ink },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.plate, { backgroundColor: c.properties }]}>
        <Icon name="user" size={38} color={c.ink} />
      </View>
      <View style={styles.foot}>
        <Text style={[textStyles.title, { color: c.onInk }]}>Leads</Text>
        <Text style={[textStyles.note, { color: c.onInk }]}>People who asked for your number</Text>
      </View>
    </Pressable>
  );
}

interface TileProps {
  icon: IconName;
  title: string;
  detail: string;
  href: Href;
  isHalf: boolean;
  isPale?: boolean;
}

function Tile({ icon, title, detail, href, isHalf, isPale = false }: TileProps) {
  const c = useColors();
  const fill = isPale ? c.propertiesPale : c.page;
  return (
    <Pressable
      onPress={() => router.push(href)}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${detail}`}
      style={({ pressed }) => [
        styles.tile,
        isHalf && styles.half,
        styles.small,
        { backgroundColor: fill, borderColor: isPale ? fill : c.line },
        pressed && styles.pressed,
      ]}
    >
      <Icon name={icon} size={26} color={c.ink} />
      <View style={styles.foot}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
        <Text style={[textStyles.note, { color: isPale ? c.ink : c.muted }]}>{detail}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { gap: 12, marginTop: 12 },
  row: { flexDirection: 'row', gap: 12 },
  stack: { gap: 12 },
  half: { flex: 1 },
  tile: { padding: 16, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  small: { minHeight: 116 },
  plate: {
    width: 76,
    height: 76,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  foot: { marginTop: 'auto', paddingTop: 12, gap: 2 },
  pressed: { transform: [{ scale: 0.98 }] },
});
