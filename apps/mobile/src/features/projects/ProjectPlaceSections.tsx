import { router } from 'expo-router';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicProject } from '@buybuild/contracts/types';
import { Section } from '@/features/estate/detail/parts';
import { mapsUrl } from '@/features/estate/listingDisplay';
import { Button } from '@/features/ui/Button';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { Icon } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { BuilderMark } from './BuilderMark';
import { builderPath } from './builderSearch';

/** The lower blocks of a project's page: who builds it, where it is and the homes listed in it. */

export function ReraAndBuilder({ project }: { project: PublicProject }) {
  const c = useColors();
  const { builder, reraNumber } = project;
  const state = project.reraState ?? 'the state';
  const since = builder.establishedYear ? `Building since ${builder.establishedYear}` : null;
  return (
    <Section title={reraNumber ? 'RERA and builder' : 'Builder'}>
      <View style={styles.cards}>
        {reraNumber ? (
          <View style={[styles.card, { borderColor: c.line }]}>
            <View style={styles.row}>
              <View style={[styles.tile, { backgroundColor: c.properties }]}>
                <Icon name="document" size={26} color={c.ink} />
              </View>
              <View style={styles.grow}>
                <Text style={[textStyles.note, { color: c.muted }]}>
                  Registered with {state} RERA as
                </Text>
                <Text style={[textStyles.rowTitle, { color: c.ink }]} selectable>
                  {reraNumber}
                </Text>
              </View>
            </View>
            {project.isReraVerified ? null : (
              <Text style={[textStyles.bodySmall, { color: c.ink }]}>
                Not yet checked by our team. Confirm it on the state RERA website.
              </Text>
            )}
          </View>
        ) : null}
        <Pressable
          onPress={() => router.push(builderPath(builder.slug))}
          accessibilityRole="button"
          accessibilityLabel={[builder.name, since, 'All projects by this builder']
            .filter(Boolean)
            .join(', ')}
          style={({ pressed }) => [
            styles.card,
            styles.row,
            { borderColor: c.line },
            pressed && styles.pressed,
          ]}
        >
          <BuilderMark name={builder.name} logoUrl={builder.logoUrl} size={56} fill={c.properties} />
          <View style={styles.grow}>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>{builder.name}</Text>
            {since ? <Text style={[textStyles.note, { color: c.muted }]}>{since}</Text> : null}
            <Text style={[textStyles.note, { color: c.muted }]}>All projects by this builder</Text>
          </View>
          <Icon name="chevronRight" size={20} color={c.ink} />
        </Pressable>
      </View>
    </Section>
  );
}

export function Location({ project }: { project: PublicProject }) {
  const c = useColors();
  const url = mapsUrl(project);
  const place = [project.localityPublic, project.city]
    .filter((part) => part.trim() !== '')
    .join(', ');
  const state = [project.state, project.pincode].filter(Boolean).join(' ');
  return (
    <Section title="Location">
      <View style={[styles.card, { borderColor: c.line }]}>
        <View style={styles.row}>
          <View style={[styles.tile, { backgroundColor: c.properties }]}>
            <Icon name="pin" size={26} color={c.ink} />
          </View>
          <View style={styles.grow}>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>{place}</Text>
            {state ? <Text style={[textStyles.bodySmall, { color: c.muted }]}>{state}</Text> : null}
          </View>
        </View>
        {url ? (
          <Button
            label="Open in Maps"
            variant="secondary"
            icon="external"
            onPress={() => void Linking.openURL(url)}
          />
        ) : null}
      </View>
    </Section>
  );
}

export function ListedHomes({ codes }: { codes: readonly string[] }) {
  if (codes.length === 0) return null;
  return (
    <Section title="Homes listed in this project">
      {codes.map((code) => (
        <DisclosureRow
          key={code}
          title={code}
          accessibilityLabel={`Open property ${code}`}
          onPress={() => router.push(`/properties/${code}`)}
        />
      ))}
    </Section>
  );
}

const styles = StyleSheet.create({
  cards: { gap: 12 },
  card: {
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  tile: {
    width: 56,
    height: 56,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
});
