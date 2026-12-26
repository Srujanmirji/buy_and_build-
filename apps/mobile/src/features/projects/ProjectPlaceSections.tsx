import { router } from 'expo-router';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicProject } from '@buybuild/contracts/types';
import { Section } from '@/features/estate/detail/parts';
import { mapsUrl } from '@/features/estate/listingDisplay';
import { ListingRowCard } from '@/features/estate/ListingRowCard';
import { useListing } from '@/features/estate/useListings';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { Icon } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { BuilderMark } from './BuilderMark';
import { builderPath } from './builderSearch';

/** The lower cards of a project's page: its registration, who builds it, where it is and the homes listed in it. */

export function ReraAndBuilder({ project }: { project: PublicProject }) {
  const c = useColors();
  const { builder, reraNumber } = project;
  const state = project.reraState ?? 'the state';
  const since = builder.establishedYear ? `Building since ${builder.establishedYear}` : null;
  return (
    <>
      {reraNumber ? (
        <Section title="RERA number" gap={2}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]} selectable>
            {reraNumber}
          </Text>
          <Text style={[textStyles.note, styles.under, { color: c.muted }]}>
            {`Registered with ${state} RERA, as given by the builder.`}
            {project.isReraVerified ? '' : ' Our team has not checked it yet. Confirm it on the state RERA website before you pay.'}
          </Text>
        </Section>
      ) : null}
      <Section title="The builder">
        <Pressable
          onPress={() => router.push(builderPath(builder.slug))}
          accessibilityRole="button"
          accessibilityLabel={[builder.name, since, 'All projects by this builder']
            .filter(Boolean)
            .join(', ')}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <BuilderMark name={builder.name} logoUrl={builder.logoUrl} size={48} fill={c.tint} />
          <View style={styles.grow}>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>{builder.name}</Text>
            {since ? <Text style={[textStyles.note, { color: c.muted }]}>{since}</Text> : null}
            <Text style={[textStyles.note, { color: c.muted }]}>All projects by this builder</Text>
          </View>
          <Icon name="chevronRight" size={18} color={c.muted} />
        </Pressable>
      </Section>
    </>
  );
}

export function Location({ project }: { project: PublicProject }) {
  const c = useColors();
  const url = mapsUrl(project);
  const place = [project.localityPublic, project.city, [project.state, project.pincode].filter(Boolean).join(' ')]
    .filter((part) => part.trim() !== '')
    .join(', ');
  return (
    <Section
      title="Where it is"
      link={url ? { label: 'Open map', accessibilityLabel: 'Open the map', onPress: () => void Linking.openURL(url) } : undefined}
    >
      <View style={styles.place}>
        <Icon name="pin" size={20} color={c.accent} />
        <Text style={[textStyles.body, styles.grow, { color: c.ink }]}>{place}</Text>
      </View>
    </Section>
  );
}

/** Each card is a request of its own, since a project names its homes by code only. */
const CARDS = 3;

export function ListedHomes({ codes, now }: { codes: readonly string[]; now: Date }) {
  if (codes.length === 0) return null;
  const rest = codes.slice(CARDS);
  return (
    <>
      <View style={styles.homes}>
        <SectionTitle title="On sale in this project" />
        {codes.slice(0, CARDS).map((code) => (
          <ListedHome key={code} code={code} now={now} />
        ))}
      </View>
      {rest.length > 0 ? (
        <OverlapCard>
          {rest.map((code) => (
            <HomeByCode key={code} code={code} />
          ))}
        </OverlapCard>
      ) : null}
    </>
  );
}

/** The home's own card, or its code alone until it loads and when it cannot. */
function ListedHome({ code, now }: { code: string; now: Date }) {
  const listing = useListing(code);
  return listing.data ? (
    <ListingRowCard listing={listing.data} now={now} />
  ) : (
    <OverlapCard>
      <HomeByCode code={code} />
    </OverlapCard>
  );
}

function HomeByCode({ code }: { code: string }) {
  return (
    <DisclosureRow
      title={code}
      accessibilityLabel={`Open property ${code}`}
      onPress={() => router.push(`/properties/${code}`)}
    />
  );
}

const styles = StyleSheet.create({
  under: { marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  place: { flexDirection: 'row', gap: 10 },
  grow: { flex: 1 },
  homes: { marginTop: 20, gap: 10 },
  pressed: { opacity: 0.75 },
});
