import { router } from 'expo-router';
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ColorValue,
  type ViewStyle,
} from 'react-native';
import type { PublicProject } from '@buybuild/contracts/types';
import { Chips, Section } from '@/features/estate/detail/parts';
import { mapsUrl, type LabelledPhoto } from '@/features/estate/listingDisplay';
import { PlanImage } from '@/features/estate/PlanImage';
import { Button } from '@/features/ui/Button';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { Icon } from '@/features/ui/Icon';
import { StatTrio } from '@/features/ui/StatTrio';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { radius, scale, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { buildingStages, landAndUnits, unitRows, type Stage } from './projectPage';

/** The drawn blocks of a project's page, from "Building stage" to the homes listed in it. */

/** The three rising blocks' heights, as drawn. */
const BLOCKS = [84, 116, 148];
const PLAN = { width: 240 * scale, height: 196 * scale };

export function BuildingStage({ project }: { project: PublicProject }) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  // Three blocks side by side cannot hold "Under construction" in large text.
  const isStacked = fontScale > stackFromScale;
  const looks: Record<Stage['state'], { fill: ViewStyle; ink: ColorValue }> = {
    past: { fill: { backgroundColor: c.properties }, ink: c.ink },
    current: { fill: { backgroundColor: c.ink }, ink: c.onInk },
    next: {
      fill: {
        backgroundColor: c.page,
        borderColor: c.muted,
        borderWidth: 1.5,
        borderStyle: 'dashed',
      },
      ink: c.ink,
    },
  };
  return (
    <Section title="Building stage">
      <View style={[isStacked ? styles.stackedStages : styles.stages, { borderColor: c.ink }]}>
        {buildingStages(project).map((stage, index) => {
          const { fill, ink } = looks[stage.state];
          return (
            <View
              key={stage.title}
              accessible
              accessibilityLabel={[
                stage.title,
                stage.when,
                stage.state === 'current' ? 'current stage' : null,
              ]
                .filter(Boolean)
                .join(', ')}
              style={[
                styles.stage,
                fill,
                !isStacked && [styles.rising, { minHeight: BLOCKS[index] }],
                stage.state === 'current' && !isStacked && styles.wide,
              ]}
            >
              <Text style={[textStyles.labelSmall, { color: ink }]}>{stage.title}</Text>
              {stage.when ? (
                <Text style={[textStyles.caption, { color: ink }]}>{stage.when}</Text>
              ) : null}
            </View>
          );
        })}
      </View>
    </Section>
  );
}

export function Units({ units }: { units: PublicProject['configurations'] }) {
  const c = useColors();
  return (
    <Section title="Unit types and prices">
      {units.length === 0 ? (
        <Text style={[textStyles.body, { color: c.muted }]}>
          The builder has not listed unit types yet.
        </Text>
      ) : (
        <View style={styles.cards}>
          {unitRows(units).map((unit, index) => (
            <View key={index} style={[styles.card, { borderColor: c.line }]}>
              <View style={styles.unitHead}>
                <Text style={[textStyles.rowTitle, { color: c.ink }]} accessibilityRole="header">
                  {unit.title}
                </Text>
                <Text style={[textStyles.titleSmall, { color: c.ink }]}>{unit.price}</Text>
              </View>
              {unit.bar ? (
                <View
                  style={[styles.track, { backgroundColor: c.propertiesPale }]}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <View
                    style={[
                      styles.fill,
                      {
                        backgroundColor: c.properties,
                        left: `${unit.bar.left * 100}%`,
                        width: `${unit.bar.width * 100}%`,
                      },
                    ]}
                  />
                </View>
              ) : null}
              {unit.areas.length > 0 ? (
                <View style={styles.areas}>
                  {unit.areas.map((area) => (
                    <View
                      key={area.label}
                      style={styles.area}
                      accessible
                      accessibilityLabel={`${area.label}, ${area.value}`}
                    >
                      <Text style={[textStyles.note, { color: c.muted }]}>{area.label}</Text>
                      <Text style={[textStyles.rowTitle, { color: c.ink }]}>{area.value}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ))}
        </View>
      )}
    </Section>
  );
}

export function About({ project }: { project: PublicProject }) {
  const c = useColors();
  const stats = landAndUnits(project);
  const description = project.description.trim();
  return (
    <>
      {description || stats.length > 0 ? (
        <Section title="About this project">
          <View style={styles.cards}>
            {description ? (
              <Text style={[textStyles.body, { color: c.ink }]}>{description}</Text>
            ) : null}
            {stats.length > 0 ? <StatTrio stats={stats} /> : null}
          </View>
        </Section>
      ) : null}
      {project.amenities.length > 0 ? (
        <Section title="Amenities">
          <Chips names={project.amenities} />
        </Section>
      ) : null}
    </>
  );
}

export function FloorPlans({
  plans,
  onOpen,
}: {
  plans: readonly LabelledPhoto[];
  onOpen: (index: number) => void;
}) {
  const c = useColors();
  if (plans.length === 0) return null;
  return (
    <Section title="Floor plans">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.plans}
      >
        {plans.map((plan, index) => {
          const said = `Plan ${index + 1} of ${plans.length}`;
          return (
            <Pressable
              key={plan.uri}
              onPress={() => onOpen(index)}
              accessibilityRole="button"
              accessibilityLabel={`Open floor plan, ${said}`}
              style={({ pressed }) => [styles.plan, pressed && styles.pressed]}
            >
              <View style={[styles.planBox, { backgroundColor: c.propertiesPale }]}>
                <PlanImage uri={plan.uri} style={styles.drawing} />
              </View>
              <View style={styles.planFoot}>
                <Text style={[textStyles.button, { color: c.ink }]}>{said}</Text>
                <Icon name="chevronRight" size={18} color={c.ink} />
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </Section>
  );
}

export function ReraAndBuilder({ project }: { project: PublicProject }) {
  const c = useColors();
  const { builder, reraNumber } = project;
  const state = project.reraState ?? 'the state';
  const logo = imageUri(builder.logoUrl, API_BASE_URL);
  const initials = builder.name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
  return (
    <Section title={reraNumber ? 'RERA and builder' : 'Builder'}>
      <View style={styles.cards}>
        {reraNumber ? (
          <View style={[styles.card, { borderColor: c.line }]}>
            <View style={styles.row}>
              <View style={[styles.tile, { backgroundColor: c.propertiesPale }]}>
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
        <View style={[styles.card, { borderColor: c.line }]}>
          <View style={styles.row}>
            <View style={[styles.tile, styles.initials, { backgroundColor: c.properties }]}>
              {logo ? (
                <Image
                  source={{ uri: logo }}
                  style={StyleSheet.absoluteFill}
                  resizeMode="cover"
                  accessibilityIgnoresInvertColors
                />
              ) : (
                <Text style={[textStyles.rowTitle, { color: c.ink }]}>{initials}</Text>
              )}
            </View>
            <View style={styles.grow}>
              <Text style={[textStyles.rowTitle, { color: c.ink }]}>{builder.name}</Text>
              {builder.establishedYear ? (
                <Text style={[textStyles.note, { color: c.muted }]}>
                  Building since {builder.establishedYear}
                </Text>
              ) : null}
            </View>
          </View>
          <DisclosureRow
            title="All projects by this builder"
            // The list is in a tab: a `push` from here would stack a second set of tabs.
            onPress={() =>
              router.dismissTo(
                { pathname: '/projects', params: { builder: builder.slug } },
                { withAnchor: true },
              )
            }
          />
        </View>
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
          <View style={[styles.tile, { backgroundColor: c.propertiesPale }]}>
            <Icon name="pin" size={26} color={c.ink} />
          </View>
          <View style={styles.grow}>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>{place}</Text>
            {state ? <Text style={[textStyles.bodySmall, { color: c.ink }]}>{state}</Text> : null}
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
  stages: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    borderBottomWidth: 3,
    paddingTop: 6,
  },
  stackedStages: { gap: 6, paddingBottom: 6, borderBottomWidth: 3, paddingTop: 6 },
  stage: {
    padding: 12,
    gap: 8,
    justifyContent: 'space-between',
    borderTopLeftRadius: radius.tile,
    borderTopRightRadius: radius.tile,
  },
  rising: { flex: 1 },
  wide: { flex: 1.35 },
  cards: { gap: 12 },
  card: {
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  unitHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
  },
  track: { height: 10, borderRadius: radius.pill },
  fill: { position: 'absolute', top: 0, bottom: 0, borderRadius: radius.pill },
  areas: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
  area: { flexGrow: 1, flexBasis: '50%' },
  plans: { gap: 10 },
  plan: { width: PLAN.width },
  planBox: {
    height: PLAN.height,
    padding: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  drawing: { flex: 1 },
  planFoot: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6 },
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
  initials: { overflow: 'hidden' },
  pressed: { opacity: 0.75 },
});
