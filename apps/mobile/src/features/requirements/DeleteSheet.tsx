import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { describeFailure, useDeleteRequirement } from './useRequirements';

interface Props {
  requirement: MyBuyerRequirement;
  isVisible: boolean;
  onClose: () => void;
}

/** "Delete this requirement?": what goes, what to do instead, and the two answers one under the other. */
export function DeleteSheet({ requirement, isVisible, onClose }: Props) {
  const c = useColors();
  const remove = useDeleteRequirement();
  const problem = remove.error
    ? describeFailure(remove.error, 'Could not delete your requirement.')
    : '';

  useEffect(() => {
    if (problem) AccessibilityInfo.announceForAccessibility(problem);
  }, [problem]);

  // Held open while it works, so a failure is said where the question was asked.
  const close = () => {
    if (remove.isPending) return;
    remove.reset();
    onClose();
  };

  return (
    <Sheet
      isVisible={isVisible}
      title="Delete this requirement?"
      onClose={close}
      footer={
        <View style={styles.answers}>
          {problem ? (
            <Text style={[textStyles.note, { color: c.danger }]} accessibilityRole="alert">
              {problem}
            </Text>
          ) : null}
          <Button
            label="Delete for good"
            variant="destructive"
            isLoading={remove.isPending}
            onPress={() => remove.mutate(requirement.id, { onSuccess: onClose })}
          />
          <Button label="Keep it" variant="quiet" disabled={remove.isPending} onPress={close} />
        </View>
      }
    >
      <View>
        <Effect
          icon="close"
          words={`This deletes it${requirement.responseCount === 0 ? '' : requirement.responseCount === 1 ? ' and its response' : ' and its responses'} for good.`}
        />
        {/* Only an open one can still be closed. */}
        {requirement.status === 'open' ? (
          <View style={[styles.ruled, { borderColor: c.line }]}>
            <Effect
              icon="lock"
              words="To hide it from agents and keep the responses, close it instead."
            />
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}

function Effect({ icon, words }: { icon: IconName; words: string }) {
  const c = useColors();
  return (
    <View style={styles.effect} accessible>
      <View style={[styles.plate, { backgroundColor: c.propertiesPale }]}>
        <Icon name={icon} size={24} color={c.ink} />
      </View>
      <Text style={[textStyles.label, styles.words, { color: c.ink }]}>{words}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  effect: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  plate: {
    width: 44,
    height: 44,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1 },
  ruled: { borderTopWidth: 1 },
  answers: { gap: 10, paddingTop: 16 },
});
