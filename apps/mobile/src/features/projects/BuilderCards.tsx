import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BuilderDirectoryEntry } from '@buybuild/contracts/types';
import { Icon } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { BuilderMark } from './BuilderMark';
import { builderPath, liveLine } from './builderSearch';

/** Only an owner's home is ever called verified, so this says what was done instead. */
export const PAPERS_CHECKED = 'Registration papers checked';

/** Said only for a builder whose registration documents our team has seen. */
export function PapersChecked() {
  const c = useColors();
  return (
    <View style={styles.checked}>
      <Icon name="document" size={16} color={c.ink} />
      <Text style={[textStyles.noteStrong, styles.shrink, { color: c.ink }]}>{PAPERS_CHECKED}</Text>
    </View>
  );
}

/** One builder of the list, on a white card. */
export function BuilderRow({ builder }: { builder: BuilderDirectoryEntry }) {
  const c = useColors();
  const line = liveLine(builder.projectCount, builder.establishedYear);
  return (
    <Pressable
      onPress={() => router.push(builderPath(builder.slug))}
      accessibilityRole="button"
      accessibilityLabel={[builder.name, builder.isVerified ? PAPERS_CHECKED : null, line, ...builder.cities]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [styles.card, { backgroundColor: c.page }, pressed && styles.pressed]}
    >
      <BuilderMark name={builder.name} logoUrl={builder.logoUrl} size={52} fill={c.tint} />
      <View style={styles.grow}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{builder.name}</Text>
        <Text style={[textStyles.note, { color: c.muted }]}>{line}</Text>
        {builder.cities.length > 0 ? (
          <Text style={[textStyles.note, { color: c.muted }]}>{builder.cities.join(', ')}</Text>
        ) : null}
        {builder.isVerified ? <PapersChecked /> : null}
      </View>
      <Icon name="chevronRight" size={18} color={c.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  checked: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  shrink: { flexShrink: 1 },
  grow: { flex: 1 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  pressed: { opacity: 0.75 },
});
