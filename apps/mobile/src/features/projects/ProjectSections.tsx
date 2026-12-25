import {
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
import type { LabelledPhoto } from '@/features/estate/listingDisplay';
import { PlanImage } from '@/features/estate/PlanImage';
import { Icon } from '@/features/ui/Icon';
import { StatTrio } from '@/features/ui/StatTrio';
import { radius, scale, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { buildingStages, landAndUnits, unitRows, type Stage } from './projectPage';

/** The drawn blocks of a project's page, from "Building stage" to its floor plans. */

/** The three rising blocks' heights, as drawn. */
const BLOCKS = [84, 116, 148];
/** Below this width the three blocks stack. */
const NARROW = 360;
const PLAN = { width: 240 * scale, height: 196 * scale };

export function BuildingStage({ project }: { project: PublicProject }) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  // Three blocks side by side cannot hold "Under construction" in large text or on a narrow phone.
  const isStacked = fontScale > stackFromScale || width < NARROW;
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
                // The middle block holds the longest word, whatever the stage.
                index === 1 && !isStacked && styles.wide,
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
              style={({ pressed }) => [
                styles.plan,
                { borderColor: c.line },
                pressed && styles.pressed,
              ]}
            >
              <PlanImage uri={plan.uri} style={styles.drawing} />
              <View style={styles.planFoot}>
                <Text style={[textStyles.button, styles.grow, { color: c.ink }]}>{said}</Text>
                <Icon name="chevronRight" size={18} color={c.ink} />
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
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
    paddingVertical: 12,
    paddingHorizontal: 8,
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
  plan: {
    width: PLAN.width,
    padding: 12,
    gap: 6,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  drawing: { height: PLAN.height },
  planFoot: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  grow: { flex: 1 },
  pressed: { opacity: 0.75 },
});
