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
  isFirst: boolean;
  isJustSent: boolean;
  onRespond: () => void;
}

/** The foot of a board card: Respond, or that it was answered and, if the API returned one, the number. */
export function BoardAnswer({ requirement, isFirst, isJustSent, onRespond }: Props) {
  const c = useColors();
  const title = requirementTitle(requirement);
  const { buyerPhone } = requirement;

  if (!requirement.hasResponded) {
    return (
      <Button
        label="Respond"
        variant={isFirst ? 'primary' : 'secondary'}
        accessibilityLabel={`Respond: ${title}`}
        onPress={onRespond}
      />
    );
  }

  if (!buyerPhone) {
    return (
      <View
        style={[styles.quiet, isJustSent && styles.top, { backgroundColor: c.propertiesPale }]}
        accessible
        accessibilityRole={isJustSent ? 'alert' : undefined}
      >
        <Icon name="check" size={20} color={c.ink} />
        <Text
          style={[
            isJustSent ? textStyles.note : textStyles.noteStrong,
            styles.words,
            { color: c.ink },
          ]}
        >
          <Text style={textStyles.noteStrong}>You responded. </Text>
          {answeredLine(null, isJustSent)}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.shared, isFirst && styles.wide, { backgroundColor: c.properties }]}>
      <View
        style={styles.sharedRow}
        accessible
        accessibilityRole={isJustSent ? 'alert' : undefined}
      >
        <View style={[styles.tick, { backgroundColor: c.page }]}>
          <Icon name="check" size={22} color={c.ink} />
        </View>
        <View style={styles.words}>
          <Text style={[textStyles.bodySmall, { color: c.ink }]}>You responded.</Text>
          <Text style={[textStyles.heading, { color: c.ink }]}>{answeredLine(buyerPhone)}</Text>
        </View>
      </View>
      <Button
        label={`Call ${formatPhone(buyerPhone)}`}
        icon="phone"
        variant={isFirst ? 'primary' : 'secondary'}
        accessibilityHint={title}
        onPress={() => void Linking.openURL(`tel:${buyerPhone}`)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  quiet: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  // Three lines of words: the tick sits level with the first.
  top: { alignItems: 'flex-start' },
  shared: { padding: 14, gap: 14, borderRadius: radius.tile, borderCurve: 'continuous' },
  // On the large card the panel reaches 6 further than the words, as drawn.
  wide: { marginHorizontal: -6 },
  sharedRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tick: {
    width: 44,
    height: 44,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1 },
});
