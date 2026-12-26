import { StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { TextLink } from '@/features/ui/TextLink';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The last card of a material's or a shop's page: a flag, the question and Report. */
export function ReportRow({
  question,
  label,
  onPress,
}: {
  question: string;
  label: string;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <OverlapCard>
      <View style={styles.row}>
        <Icon name="flag" size={20} color={c.ink} />
        <Text style={[textStyles.body, styles.words, { color: c.ink }]}>{question}</Text>
        <TextLink
          label="Report"
          accessibilityLabel={label}
          variant="strong"
          isAtEnd
          onPress={onPress}
        />
      </View>
    </OverlapCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 160 },
});
