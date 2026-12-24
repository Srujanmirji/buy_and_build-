import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { DeleteSheet } from './DeleteSheet';
import { CAP_MESSAGE, canOpenAnother, requirementActions } from './requirementState';
import { describeFailure, useUpdateRequirement } from './useRequirements';

/** Change, Close or Reopen, and Delete: a row of three, or Delete alone on a removed one. */
export function CardActions({
  requirement,
  all,
  title,
  fill,
  isClose,
}: {
  requirement: MyBuyerRequirement;
  all: readonly MyBuyerRequirement[];
  title: string;
  fill: string;
  isClose: boolean;
}) {
  const c = useColors();
  const [problem, setProblem] = useState('');
  const [isDeleting, setDeleting] = useState(false);
  const update = useUpdateRequirement();
  const actions = requirementActions(requirement.status);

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

  return (
    <>
      <View style={[styles.actions, isClose && styles.closer]}>
        {actions.canChange ? (
          <CardAction
            label="Change"
            title={title}
            fill={fill}
            isDisabled={update.isPending}
            onPress={() =>
              router.push({ pathname: '/requirements/form', params: { id: requirement.id } })
            }
          />
        ) : null}
        {actions.toggle ? (
          <CardAction
            label={actions.toggle.label}
            title={title}
            fill={fill}
            isDisabled={update.isPending}
            onPress={toggle}
          />
        ) : null}
        {actions.canDelete ? (
          <View style={styles.action}>
            <Button
              label="Delete"
              variant="destructive"
              accessibilityHint={title}
              disabled={update.isPending}
              onPress={() => setDeleting(true)}
            />
          </View>
        ) : null}
      </View>
      {problem ? (
        <Text style={[textStyles.body, styles.note, { color: c.danger }]} accessibilityRole="alert">
          {problem}
        </Text>
      ) : null}
      <DeleteSheet
        requirement={requirement}
        isVisible={isDeleting}
        onClose={() => setDeleting(false)}
      />
    </>
  );
}

/** A filled button with no outline, white on the grey closed card: `Button` has no such look. */
function CardAction(props: {
  label: string;
  title: string;
  fill: string;
  isDisabled: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.isDisabled}
      accessibilityRole="button"
      accessibilityHint={props.title}
      accessibilityState={{ disabled: props.isDisabled }}
      style={({ pressed }) => [
        styles.action,
        styles.filled,
        { backgroundColor: props.fill },
        pressed && styles.pressed,
      ]}
    >
      <Text
        style={[textStyles.button, styles.centre, { color: props.isDisabled ? c.muted : c.ink }]}
      >
        {props.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  actions: { marginTop: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  closer: { marginTop: 12 },
  // A third each; large text drops one under the others.
  action: { flexGrow: 1, flexBasis: 84 },
  filled: {
    minHeight: 52,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centre: { textAlign: 'center' },
  note: { marginTop: 8 },
  pressed: { opacity: 0.75 },
});
