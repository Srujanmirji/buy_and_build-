import type { ReactNode } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import type { BuyerRequirementForSeller } from '@buybuild/contracts/types';
import { formatPhone } from '@buybuild/utils/formatters';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { requirementTitle } from './requirementDisplay';
import { answeredLine } from './requirementState';

interface Props {
  requirement: BuyerRequirementForSeller;
  isJustSent: boolean;
  onRespond: () => void;
  /** "Report or block", beside it. */
  report: ReactNode;
}

/** The foot of a board card: Respond, or that it was answered and, if the API returned one, the number. */
export function BoardAnswer({ requirement, isJustSent, onRespond, report }: Props) {
  const c = useColors();
  const title = requirementTitle(requirement);
  const { buyerPhone } = requirement;

  if (!requirement.hasResponded) {
    return (
      <View style={styles.foot}>
        <View style={styles.respond}>
          <Button
            label="Respond"
            variant="soft"
            size="small"
            isStretched
            accessibilityLabel={`Respond: ${title}`}
            onPress={onRespond}
          />
        </View>
        {report}
      </View>
    );
  }

  return (
    <>
      <View style={[styles.answered, { backgroundColor: c.goodPale }]}>
        <Icon name="check" size={20} color={c.good} />
        <View style={styles.words} accessible accessibilityRole={isJustSent ? 'alert' : undefined}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>You responded</Text>
          <Text style={[textStyles.note, { color: c.ink }]}>
            {answeredLine(buyerPhone, isJustSent)}
          </Text>
        </View>
        {report}
      </View>
      {buyerPhone ? (
        <Button
          label={`Call ${formatPhone(buyerPhone)}`}
          variant="soft"
          accessibilityHint={title}
          onPress={() => void Linking.openURL(`tel:${buyerPhone}`)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  foot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16 },
  respond: { flexGrow: 1, flexBasis: 140 },
  answered: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  // Large text sends the link under the words.
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 130, paddingVertical: 6 },
});
