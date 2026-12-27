import { StyleSheet, Text, View } from 'react-native';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { IconRow, RowsCard } from './IconRow';
import { tradePlural } from './providerDisplay';
import { otherTrades } from './tradeLayout';
import { tradeIcon } from './tradePhotos';

const SHOWN = 2;

/** Under a trade's list: two more trades to look at, and what the pictures are. */
export function AlsoNeeded({ trade, onPick }: { trade: string; onPick: (trade: string) => void }) {
  const c = useColors();
  return (
    <View style={styles.all}>
      <SectionTitle title="Other trades" />
      <RowsCard>
        {otherTrades(trade, SHOWN).map((each) => (
          <IconRow
            key={each}
            icon={tradeIcon(each)}
            title={tradePlural(each)}
            onPress={() => onPick(each)}
          />
        ))}
      </RowsCard>
      <Text style={[textStyles.note, { color: c.muted }]}>
        The pictures show the trade, not the person who will come.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { marginTop: 20, gap: 10 },
});
