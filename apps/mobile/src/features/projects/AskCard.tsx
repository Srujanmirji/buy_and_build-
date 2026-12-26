import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ProjectCard } from '@buybuild/contracts/types';
import { Section } from '@/features/estate/detail/parts';
import { Chip } from '@/features/ui/Chip';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** What asking or revealing does, said in the page; on a builder's page, with which project it is about. */
export function AskCard({
  title,
  words,
  projects = [],
  chosen,
  onChoose,
  children,
}: {
  title: string;
  words: string;
  projects?: readonly ProjectCard[];
  chosen?: string;
  onChoose?: (projectCode: string) => void;
  children?: ReactNode;
}) {
  const c = useColors();
  return (
    <Section title={title} gap={4}>
      <View style={styles.stack}>
        <Text style={[textStyles.body, { color: c.ink }]}>{words}</Text>
        {projects.length > 1 ? (
          <View accessibilityRole="radiogroup" accessibilityLabel="About which project?" style={styles.pick}>
            <Text style={[textStyles.label, { color: c.ink }]}>About which project?</Text>
            <View style={styles.pills}>
              {projects.map((project) => (
                <Chip
                  key={project.projectCode}
                  role="radio"
                  label={project.name}
                  isSelected={project.projectCode === chosen}
                  onPress={() => onChoose?.(project.projectCode)}
                />
              ))}
            </View>
          </View>
        ) : null}
        {children}
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  pick: { gap: 8 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
