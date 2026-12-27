import { Pressable, StyleSheet, Text, View } from 'react-native';
import { goToSection } from '@/features/navigation/goToSection';
import { Icon, type IconName } from '@/features/ui/Icon';
import { toneColors } from '@/features/ui/tone';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** Materials and Services side by side, each in its colour: strong on Home, pale on Not found. */
export function SectionTiles({ isPale = false }: { isPale?: boolean }) {
  return (
    <View style={styles.row}>
      <Tile
        section="materials"
        icon="lorry"
        title="Materials"
        line="Compare shop prices"
        isPale={isPale}
      />
      <Tile
        section="services"
        icon="wrench"
        title="Services"
        line="Find a trade nearby"
        isPale={isPale}
      />
    </View>
  );
}

interface TileProps {
  section: 'materials' | 'services';
  icon: IconName;
  title: string;
  line: string;
  isPale: boolean;
}

function Tile({ section, icon, title, line, isPale }: TileProps) {
  const c = useColors();
  const { tintStrong: fill, tint: pale } = toneColors(section);
  return (
    <Pressable
      onPress={() => goToSection('properties', section)}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${line}`}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: isPale ? pale : fill },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.circle, { backgroundColor: c.page }]}>
        <Icon name={icon} size={22} color={c.ink} />
      </View>
      <View>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
        <Text style={[textStyles.note, { color: c.ink }]}>{line}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  tile: {
    flex: 1,
    minHeight: 116,
    justifyContent: 'space-between',
    gap: 12,
    padding: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  circle: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { transform: [{ scale: 0.97 }] },
});
