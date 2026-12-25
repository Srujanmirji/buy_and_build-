import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BuilderDirectoryEntry } from '@buybuild/contracts/types';
import { CountTiles } from '@/features/ui/CountTiles';
import { Icon } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { BuilderMark } from './BuilderMark';
import { builderPath, liveLine } from './builderSearch';

const open = (slug: string) => router.push(builderPath(slug));

/** Said only for a builder whose registration documents our team has seen. */
export function VerifiedBuilder() {
  const c = useColors();
  return (
    <View style={styles.verified}>
      <Icon name="check" size={18} color={c.ink} />
      <Text style={[textStyles.noteStrong, styles.shrink, { color: c.ink }]}>Verified builder</Text>
    </View>
  );
}

function label(builder: BuilderDirectoryEntry) {
  return [
    builder.name,
    builder.isVerified ? 'Verified builder' : null,
    liveLine(builder.projectCount, builder.establishedYear),
    ...builder.cities,
  ]
    .filter(Boolean)
    .join(', ');
}

/** The first builder of the list, drawn large. */
export function BuilderLead({ builder }: { builder: BuilderDirectoryEntry }) {
  const c = useColors();
  const tiles = [
    {
      value: builder.projectCount,
      label: builder.projectCount === 1 ? 'Live project' : 'Live projects',
    },
    ...(builder.establishedYear
      ? [{ value: builder.establishedYear, label: 'Building since' }]
      : []),
  ];
  return (
    <Pressable
      onPress={() => open(builder.slug)}
      accessibilityRole="button"
      accessibilityLabel={label(builder)}
      style={({ pressed }) => [
        styles.lead,
        { backgroundColor: c.properties },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.row}>
        <BuilderMark name={builder.name} logoUrl={builder.logoUrl} size={72} fill={c.page} />
        <View style={styles.grow}>
          <Text style={[textStyles.heading, { color: c.ink }]}>{builder.name}</Text>
          {builder.isVerified ? <VerifiedBuilder /> : null}
        </View>
        <Icon name="chevronRight" size={20} color={c.ink} />
      </View>
      <View style={[styles.inner, { backgroundColor: c.page }]}>
        <CountTiles tiles={tiles} size="large" />
        {builder.cities.length > 0 ? (
          <View style={styles.place}>
            <Icon name="pin" size={18} color={c.ink} />
            <Text style={[textStyles.body, styles.shrink, { color: c.ink }]}>
              {builder.cities.join(', ')}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/** The rest, as rows of one bordered card. */
export function BuilderRow({
  builder,
  isFirst,
  isLast,
}: {
  builder: BuilderDirectoryEntry;
  isFirst: boolean;
  isLast: boolean;
}) {
  const c = useColors();
  return (
    <View
      style={[styles.side, { borderColor: c.line }, isFirst && styles.first, isLast && styles.last]}
    >
      <Pressable
        onPress={() => open(builder.slug)}
        accessibilityRole="button"
        accessibilityLabel={label(builder)}
        style={({ pressed }) => [
          styles.row,
          styles.item,
          !isFirst && [styles.divided, { borderColor: c.line }],
          pressed && styles.pressed,
        ]}
      >
        <BuilderMark
          name={builder.name}
          logoUrl={builder.logoUrl}
          size={56}
          fill={c.propertiesPale}
        />
        <View style={styles.grow}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{builder.name}</Text>
          {builder.isVerified ? <VerifiedBuilder /> : null}
          <Text style={[textStyles.note, { color: c.ink }]}>
            {liveLine(builder.projectCount, builder.establishedYear)}
          </Text>
          {builder.cities.length > 0 ? (
            <Text style={[textStyles.note, { color: c.muted }]}>{builder.cities.join(', ')}</Text>
          ) : null}
        </View>
        <Icon name="chevronRight" size={20} color={c.ink} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  shrink: { flexShrink: 1 },
  grow: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  lead: {
    padding: 8,
    paddingTop: 18,
    gap: 18,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  inner: { padding: 12, gap: 12, borderRadius: radius.control, borderCurve: 'continuous' },
  place: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  side: { paddingHorizontal: 16, borderLeftWidth: 1, borderRightWidth: 1 },
  first: { borderTopWidth: 1, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  last: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: radius.card,
    borderBottomRightRadius: radius.card,
  },
  item: { minHeight: 48, paddingVertical: 16 },
  divided: { borderTopWidth: 1 },
  pressed: { opacity: 0.75 },
});
