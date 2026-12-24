import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { CutOut } from '@/features/ui/CutOut';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { pageEdge, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** How far the card reaches up over the villa. */
const LIFT = 48;
/** The month's count is drawn about this many times the display size. */
const COUNT_SCALE = 5;

/** Nothing on sale: what every account gets, and back to looking for a home. */
export function FreeDuringLaunch({ freeReveals }: { freeReveals: number }) {
  const c = useColors();
  const { display } = textStyles;
  const size = {
    fontSize: display.fontSize * COUNT_SCALE,
    lineHeight: display.fontSize * COUNT_SCALE,
  };
  return (
    <>
      <ScreenHeader tone="properties" leading="back" title="Free during launch">
        <View
          accessible
          accessibilityLabel={`${freeReveals} owner numbers a month for every account`}
          style={styles.count}
        >
          <Text style={[display, size, { color: c.ink }]} maxFontSizeMultiplier={1}>
            {freeReveals}
          </Text>
          <Text style={[textStyles.heading, styles.words, { color: c.ink }]}>
            {'owner numbers\na month for\nevery account'}
          </Text>
        </View>
        <View style={styles.villaGround}>
          <View style={styles.villa}>
            <CutOut name="villaCut" height={200 * scale} />
          </View>
        </View>
      </ScreenHeader>
      <View style={styles.sides}>
        <OverlapCard lift={LIFT}>
          <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
            No charge
          </Text>
          <Text style={[textStyles.body, styles.note, { color: c.muted }]}>
            Premium is not on sale yet.
          </Text>
          <Button label="Search homes" onPress={() => router.dismissTo('/properties')} />
        </OverlapCard>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  count: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  words: { flex: 1 },
  // Cancels the tint's own foot, so the villa stands on the edge of it.
  // 210 of villa, and the 48 of open tint drawn above it.
  villaGround: { height: 258 * scale, marginBottom: -24 },
  villa: { position: 'absolute', bottom: 0, right: -34 * scale, width: 390 * scale },
  sides: { paddingHorizontal: pageEdge },
  note: { marginTop: 2, marginBottom: 14 },
});
