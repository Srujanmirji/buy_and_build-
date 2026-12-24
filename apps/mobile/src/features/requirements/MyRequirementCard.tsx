import { useState } from 'react';
import { router } from 'expo-router';
import { Alert, StyleSheet, Text, View } from 'react-native';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { TextLink } from '@/features/ui/TextLink';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { postedOn, requirementLine, requirementTitle } from './requirementDisplay';
import { CAP_MESSAGE, STATUS_WORDS, canOpenAnother, contactLine, requirementActions } from './requirementState';
import { RequirementResponses } from './RequirementResponses';
import { describeFailure, useDeleteRequirement, useUpdateRequirement } from './useRequirements';

interface Props {
  requirement: MyBuyerRequirement;
  /** Every requirement of this buyer, to hold the open cap before asking the API to reopen one. */
  all: readonly MyBuyerRequirement[];
}

const LINE = ['Budget', 'Bedrooms', 'Area', 'Furnishing', 'Possession', 'Localities'];

/** One of the buyer's own requirements: its state, its responses, and what they can do about it. */
export function MyRequirementCard({ requirement, all }: Props) {
  const c = useColors();
  const [problem, setProblem] = useState('');
  const update = useUpdateRequirement();
  const remove = useDeleteRequirement();
  const actions = requirementActions(requirement.status);
  const title = requirementTitle(requirement);
  const line = requirementLine(requirement, LINE);
  const isBusy = update.isPending || remove.isPending;
  const isRemoved = requirement.status === 'removed';

  const toggle = () => {
    if (!actions.toggle) return;
    if (actions.toggle.next === 'open' && !canOpenAnother(all)) {
      setProblem(CAP_MESSAGE);
      return;
    }
    setProblem('');
    update.mutate(
      { id: requirement.id, patch: { status: actions.toggle.next } },
      { onError: (error) => setProblem(describeFailure(error, 'Could not save your changes.')) },
    );
  };

  const confirmDelete = () =>
    Alert.alert(
      'Delete this requirement?',
      `This deletes it and ${requirement.responseCount === 1 ? 'its response' : 'its responses'} for good. To hide it from agents and keep the responses, close it instead.`,
      [
        { text: 'Keep it', style: 'cancel' },
        {
          text: 'Delete for good',
          style: 'destructive',
          onPress: () => {
            setProblem('');
            remove.mutate(requirement.id, {
              onError: (error) => setProblem(describeFailure(error, 'Could not delete your requirement.')),
            });
          },
        },
      ],
    );

  return (
    <View>
      <Text style={[textStyles.caption, { color: c.muted }]}>
        {STATUS_WORDS[requirement.status]} · Posted {postedOn(requirement.createdAt)}
      </Text>
      <Text style={[textStyles.title, styles.title, { color: c.ink }]} accessibilityRole="header">
        {title}
      </Text>
      {line ? <Text style={[textStyles.body, styles.line, { color: c.muted }]}>{line}</Text> : null}

      {isRemoved ? (
        <Text style={[textStyles.body, styles.note, { color: c.danger }]}>
          Our team removed this requirement{requirement.removedReason ? `: ${requirement.removedReason}` : '.'} It cannot be changed.
        </Text>
      ) : null}

      {requirement.responseCount > 0 ? (
        <RequirementResponses requirement={requirement} title={title} />
      ) : isRemoved ? null : (
        <Text style={[textStyles.body, styles.line, { color: c.muted }]}>No responses</Text>
      )}

      <View style={styles.actions}>
        {actions.canChange ? (
          <TextLink
            label="Change"
            accessibilityHint={title}
            isDisabled={isBusy}
            onPress={() => router.push({ pathname: '/requirements/form', params: { id: requirement.id } })}
          />
        ) : null}
        {actions.toggle ? <TextLink label={actions.toggle.label} accessibilityHint={title} isDisabled={isBusy} onPress={toggle} /> : null}
        {actions.canDelete ? (
          <TextLink label="Delete" variant="danger" accessibilityHint={title} isDisabled={isBusy} onPress={confirmDelete} />
        ) : null}
      </View>
      {problem ? (
        <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
          {problem}
        </Text>
      ) : null}
      {/* Not drawn, so both go under the drawn part. */}
      {requirement.note ? <Text style={[textStyles.body, styles.note, { color: c.inkSoft }]}>“{requirement.note}”</Text> : null}
      {/* With responses, the note under them says who has the number. */}
      {requirement.responseCount === 0 && requirement.contactPreference === 'share_phone' && !isRemoved ? (
        <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>{contactLine(requirement.contactPreference)}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: 4 },
  line: { marginTop: 2 },
  note: { marginTop: 8 },
  actions: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', columnGap: 28 },
});
