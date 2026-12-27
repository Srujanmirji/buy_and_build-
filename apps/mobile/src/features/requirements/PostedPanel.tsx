import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { IconRow } from '@/features/estate/IconRow';
import { isPushAvailable } from '@/features/notifications/pushDevice';
import { usePush } from '@/features/notifications/PushProvider';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { pageEdge, radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { matchingSearch } from './matchingSearch';
import { RequirementsPage } from './RequirementsPage';
import { RequirementSummary } from './RequirementSummary';

/** Sent (board RequirementPosted): what was posted, and what to do while they wait. */
export function PostedPanel({
  requirement,
  onAnother,
}: {
  requirement: MyBuyerRequirement;
  onAnother: () => void;
}) {
  const c = useColors();
  const push = usePush();

  return (
    <RequirementsPage
      leading="close"
      footSide={<Button label="Post another" variant="secondary" onPress={onAnother} />}
      foot={<Button label="My requirements" onPress={() => router.replace('/requirements')} />}
    >
      <View style={styles.edges}>
        <HousePanel
          look="good"
          icon="check"
          title="Your requirement is live"
          message="Owners, agents and builders can read it now. We tell you when someone responds."
          isAlert
        />
        <View style={[styles.card, { backgroundColor: c.page }]}>
          <RequirementSummary requirement={requirement} />
        </View>
        <SectionTitle title="While you wait" />
        <View style={[styles.rows, { backgroundColor: c.page }]}>
          <IconRow
            icon="search"
            title="See homes that fit now"
            note={`In ${requirement.city}`}
            // A `push` from this stack would lay a second set of tabs over the first.
            onPress={() =>
              router.dismissTo({ pathname: '/properties', params: matchingSearch(requirement) })
            }
          />
          {isPushAvailable && push.isReady && !push.isEnabled && !push.isBlocked ? (
            <IconRow
              icon="bell"
              title="Turn on notifications"
              note="So you do not miss a response"
              onPress={() => void push.setEnabled(true)}
            />
          ) : null}
        </View>
      </View>
    </RequirementsPage>
  );
}

const styles = StyleSheet.create({
  edges: { paddingTop: 16, paddingHorizontal: pageEdge, gap: 12 },
  card: { padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  rows: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
});
