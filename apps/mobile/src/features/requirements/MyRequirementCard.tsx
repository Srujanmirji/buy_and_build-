import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { Icon } from '@/features/ui/Icon';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { RedNote } from '@/features/reveals/CardParts';
import { CardActions } from './CardActions';
import { asSentence, requirementTitle } from './requirementDisplay';
import { RequirementResponses } from './RequirementResponses';
import { RequirementSummary } from './RequirementSummary';
import { responseCountText } from './requirementState';

interface Props {
  requirement: MyBuyerRequirement;
  /** Every requirement of this buyer, to hold the open cap before asking the API to reopen one. */
  all: readonly MyBuyerRequirement[];
  /** The first on the page shows its responses without being asked. */
  isFirst: boolean;
}

/** One of the buyer's own requirements: its state, what they can do about it, and its responses. */
export function MyRequirementCard({ requirement, all, isFirst }: Props) {
  const c = useColors();
  const [isOpen, setOpen] = useState(isFirst);
  const { status, responseCount, removedReason, note } = requirement;
  const title = requirementTitle(requirement);

  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      <RequirementSummary requirement={requirement}>
        {note ? <Text style={[textStyles.body, { color: c.ink }]}>{note}</Text> : null}
        {status === 'removed' ? (
          <RedNote
            title="Our team removed this requirement"
            message={`${removedReason ? `${asSentence(removedReason)} ` : ''}It cannot be changed.`}
          />
        ) : null}
        {responseCount === 0 && status !== 'removed' ? (
          <Text style={[textStyles.body, { color: c.muted }]}>
            {status === 'open' ? 'No responses yet.' : 'Nobody can see this one now.'}
          </Text>
        ) : null}
      </RequirementSummary>
      <CardActions requirement={requirement} all={all} title={title} />
      {responseCount > 0 ? (
        <View style={[styles.responses, { borderColor: c.line }]}>
          <ResponsesToggle
            count={responseCount}
            title={title}
            isOpen={isOpen}
            onPress={() => setOpen(!isOpen)}
          />
          {isOpen ? <RequirementResponses requirement={requirement} title={title} /> : null}
        </View>
      ) : null}
    </View>
  );
}

function ResponsesToggle({
  count,
  title,
  isOpen,
  onPress,
}: {
  count: number;
  title: string;
  isOpen: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  const action = isOpen ? 'Hide responses' : 'Show responses';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${responseCountText(count)}, ${action}, ${title}`}
      accessibilityState={{ expanded: isOpen }}
      style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
    >
      <Text style={[textStyles.heading, styles.count, { color: c.ink }]}>
        {responseCountText(count)}
      </Text>
      <View collapsable={false} style={isOpen && styles.up}>
        <Icon name="chevronDown" size={20} color={c.ink} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 12, borderRadius: radius.card, borderCurve: 'continuous' },
  // The bar brings its own room at the foot.
  responses: { marginBottom: -8, borderTopWidth: 1 },
  toggle: { minHeight: minTouch + 4, flexDirection: 'row', alignItems: 'center', gap: 12 },
  count: { flex: 1 },
  up: { transform: [{ rotate: '180deg' }] },
  pressed: { opacity: 0.75 },
});
