import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicProject } from '@buybuild/contracts/types';
import { IconFacts, IconList, Section } from '@/features/estate/detail/parts';
import type { LabelledPhoto } from '@/features/estate/listingDisplay';
import { PlanImage } from '@/features/estate/PlanImage';
import { FactRows } from '@/features/ui/FactRows';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { buildingStages, landAndUnits, unitRows } from './projectPage';

/** The cards of a project's page, from how far along it is to its floor plans. */

/** A bar in three parts, filled up to the stage it is at. The builder gives a stage and dates, never a percentage. */
export function BuildingStage({ project }: { project: PublicProject }) {
  const c = useColors();
  const stages = buildingStages(project);
  const now = stages.find((stage) => stage.state === 'current')?.title ?? '';
  return (
    <Section title="How far along is it?">
      <View style={styles.bar} accessible accessibilityRole="image" accessibilityLabel={`Now: ${now}`}>
        {stages.map((stage) => (
          <View key={stage.title} style={[styles.part, { backgroundColor: stage.state === 'next' ? c.tintStrong : c.accent }]} />
        ))}
      </View>
      <FactRows facts={stages.flatMap(({ title, when }) => (when ? [{ label: title, value: when }] : []))} />
    </Section>
  );
}

export function Units({ units }: { units: PublicProject['configurations'] }) {
  const c = useColors();
  const rows = unitRows(units);
  return (
    <Section title="Sizes and prices">
      {rows.length === 0 ? (
        <Text style={[textStyles.body, { color: c.muted }]}>
          The builder has not listed unit types yet.
        </Text>
      ) : (
        <>
          {rows.map((unit, index) => (
            <View key={index} style={[styles.unit, index > 0 && [styles.divided, { borderColor: c.line }]]} accessible>
              <View style={styles.unitWords}>
                <Text style={[textStyles.rowTitle, { color: c.ink }]}>{unit.title}</Text>
                {unit.areas ? <Text style={[textStyles.note, { color: c.muted }]}>{unit.areas}</Text> : null}
              </View>
              <Text style={[textStyles.price, { color: c.ink }]}>{unit.price}</Text>
            </View>
          ))}
          <Text style={[textStyles.note, { color: c.muted }]}>
            Carpet is the floor you walk on. Built-up also counts walls and balcony.
          </Text>
        </>
      )}
    </Section>
  );
}

export function About({ project }: { project: PublicProject }) {
  const c = useColors();
  const figures = landAndUnits(project);
  const description = project.description.trim();
  return (
    <>
      {figures.length > 0 ? (
        <View style={[styles.figures, { backgroundColor: c.page }]}>
          <IconFacts facts={figures} />
        </View>
      ) : null}
      {description ? (
        <Section title="About this project" gap={4}>
          <Text style={[textStyles.body, { color: c.ink }]}>{description}</Text>
        </Section>
      ) : null}
      {project.amenities.length > 0 ? (
        <Section title="For everyone living here">
          <IconList names={project.amenities} />
        </Section>
      ) : null}
    </>
  );
}

/** The first plan large; the viewer has the rest. */
export function FloorPlans({
  plans,
  onOpen,
}: {
  plans: readonly LabelledPhoto[];
  onOpen: (index: number) => void;
}) {
  const c = useColors();
  const first = plans[0];
  if (!first) return null;
  return (
    <Section
      title={plans.length === 1 ? 'Floor plan' : 'Floor plans'}
      link={
        plans.length > 1
          ? { label: `See all ${plans.length}`, accessibilityLabel: `See all ${plans.length} floor plans`, onPress: () => onOpen(0) }
          : undefined
      }
    >
      <Pressable
        onPress={() => onOpen(0)}
        accessibilityRole="button"
        accessibilityLabel={`Open floor plan, Plan 1 of ${plans.length}`}
        style={({ pressed }) => [styles.plan, { backgroundColor: c.surface }, pressed && styles.pressed]}
      >
        <PlanImage uri={first.uri} style={styles.words} isLarge />
      </Pressable>
    </Section>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', gap: 4, marginBottom: 8 },
  part: { flex: 1, height: 9, borderRadius: radius.pill },
  unit: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingVertical: 12 },
  divided: { borderTopWidth: 1 },
  words: { flex: 1 },
  // Wide enough to push the price under it, not to be squashed, when the text is large.
  unitWords: { flexGrow: 1, flexShrink: 1, flexBasis: 140 },
  figures: { marginTop: 12, padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  plan: { height: 236 * scale, padding: 10, borderRadius: radius.control, borderCurve: 'continuous', overflow: 'hidden' },
  pressed: { opacity: 0.75 },
});
