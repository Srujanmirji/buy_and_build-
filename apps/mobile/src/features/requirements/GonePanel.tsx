import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { IconRow } from '@/features/estate/IconRow';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { Icon } from '@/features/ui/Icon';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { requirementKind } from './requirementDisplay';
import { responseCountText } from './requirementState';
import { RequirementsPage } from './RequirementsPage';

/** A requirement that is no longer in the buyer's list (board RequirementGone), with the ones that are. */
export function GonePanel({ all }: { all: readonly MyBuyerRequirement[] }) {
  const c = useColors();
  const open = all.filter((requirement) => requirement.status === 'open');
  const toList = () => router.replace('/requirements');
  return (
    <RequirementsPage title="Requirement">
      <View style={styles.edges}>
        <HousePanel
          icon="document"
          title="This requirement is gone"
          message="It was deleted, or it is not yours."
          isAlert
        >
          <Button label="My requirements" onPress={toList} />
          <Button
            label="Post again"
            variant="secondary"
            onPress={() => router.replace('/requirements/form')}
          />
        </HousePanel>
        {open.length > 0 ? (
          <>
            <SectionTitle title="Your open ones" />
            <View style={[styles.rows, { backgroundColor: c.page }]}>
              {open.map((requirement) => (
                <IconRow
                  key={requirement.id}
                  icon="home"
                  title={requirementKind(requirement)}
                  note={`${requirement.localities.join(', ') || requirement.city}, ${
                    requirement.responseCount === 0
                      ? 'no responses yet'
                      : responseCountText(requirement.responseCount)
                  }`}
                  onPress={toList}
                />
              ))}
            </View>
          </>
        ) : null}
        <View style={styles.ask}>
          <Icon name="help" size={20} color={c.ink} />
          <Text style={[textStyles.body, styles.words, { color: c.ink }]}>
            Did not delete it yourself?
          </Text>
          <TextLink label="Ask our team" isAtEnd onPress={() => router.push('/support/new')} />
        </View>
      </View>
    </RequirementsPage>
  );
}

const styles = StyleSheet.create({
  edges: { paddingTop: 16, paddingHorizontal: pageEdge, gap: 12 },
  rows: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  ask: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  words: { flex: 1 },
});
