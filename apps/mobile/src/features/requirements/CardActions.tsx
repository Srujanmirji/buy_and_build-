import { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { useBlockedGate } from '@/features/account/BlockedSheet';
import { Button } from '@/features/ui/Button';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { DeleteSheet } from './DeleteSheet';
import { CAP_MESSAGE, canOpenAnother, requirementActions } from './requirementState';
import { describeFailure, useUpdateRequirement } from './useRequirements';

/** Change, Close or Open again, and Delete: a row of three, or Delete alone on a removed one. */
export function CardActions({
  requirement,
  all,
  title,
}: {
  requirement: MyBuyerRequirement;
  all: readonly MyBuyerRequirement[];
  title: string;
}) {
  const c = useColors();
  const [problem, setProblem] = useState('');
  const [isDeleting, setDeleting] = useState(false);
  const update = useUpdateRequirement();
  const gate = useBlockedGate();
  const actions = requirementActions(requirement.status);

  const toggle = () => {
    if (!actions.toggle || gate.stop()) return;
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

  return (
    <>
      <View style={styles.actions}>
        {actions.canChange ? (
          <CardAction
            label="Change"
            title={title}
            isDisabled={update.isPending}
            onPress={() => {
              if (!gate.stop())
                router.push({ pathname: '/requirements/form', params: { id: requirement.id } });
            }}
          />
        ) : null}
        {actions.toggle ? (
          <CardAction
            label={actions.toggle.label}
            title={title}
            isDisabled={update.isPending}
            onPress={toggle}
          />
        ) : null}
        {actions.canDelete ? (
          <CardAction
            label="Delete"
            title={title}
            isDisabled={update.isPending}
            onPress={() => {
              if (!gate.stop()) setDeleting(true);
            }}
          />
        ) : null}
      </View>
      {problem ? (
        <Text style={[textStyles.body, styles.note, { color: c.danger }]} accessibilityRole="alert">
          {problem}
        </Text>
      ) : null}
      {gate.sheet}
      <DeleteSheet
        requirement={requirement}
        isVisible={isDeleting}
        onClose={() => setDeleting(false)}
      />
    </>
  );
}

function CardAction(props: {
  label: string;
  title: string;
  isDisabled: boolean;
  onPress: () => void;
}) {
  return (
    <View style={styles.action}>
      <Button
        label={props.label}
        variant="secondary"
        size="small"
        isStretched
        accessibilityHint={props.title}
        disabled={props.isDisabled}
        onPress={props.onPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // A third each; large text drops one under the others.
  action: { flexGrow: 1, flexBasis: 'auto' },
  note: { marginTop: 8 },
});
