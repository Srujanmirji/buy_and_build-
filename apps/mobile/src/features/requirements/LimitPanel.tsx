import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Button } from '@/features/ui/Button';
import { housePath } from '@/features/ui/housePath';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { displayMaxScale, pageEdge, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { MAX_OPEN_REQUIREMENTS } from './requirementForm';
import { CAP_MESSAGE } from './requirementState';
import { BackLabel, FORM_LABEL } from './RequirementsPage';

const LIFT = 60;
/** The big count is drawn 148 high, from the largest type size. */
const BIG = 148 / 46;
/** One house of the row, as drawn: 68 by 129 with two windows and a door. */
const HOUSE = housePath(68, 129, 26, 9);
const OPENINGS = 'M14 36h14v18h-14z M40 36h14v18h-14z M25 128v-34h18v34z';
const HOUSES = Array.from({ length: MAX_OPEN_REQUIREMENTS }, (_, index) => ({
  x: 1 + (index % 5) * 75.5,
  y: 1 + Math.floor(index / 5) * 141,
}));

/** Ten are open: a street of ten houses, and the one way on. */
export function LimitPanel() {
  const c = useColors();
  const bottomInset = useBottomInset();
  const rows = Math.ceil(MAX_OPEN_REQUIREMENTS / 5);
  const height = rows * 141 - 10;

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 32 + bottomInset }}
      >
        <ScreenHeader
          tone="properties"
          leading="back"
          right={<BackLabel words={FORM_LABEL} />}
          overlap={LIFT + 12}
        >
          <View accessible accessibilityRole="header">
            <Text
              style={[
                textStyles.display,
                styles.number,
                {
                  fontSize: textStyles.display.fontSize * BIG,
                  lineHeight: textStyles.display.fontSize * BIG,
                  color: c.ink,
                },
              ]}
              maxFontSizeMultiplier={displayMaxScale}
            >
              {MAX_OPEN_REQUIREMENTS}
            </Text>
            <Text style={[textStyles.pageTitle, { color: c.ink }]}>requirements are open</Text>
          </View>
          <View
            style={styles.street}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Svg width="100%" height="100%" viewBox={`0 0 372 ${height}`}>
              {HOUSES.map(({ x, y }) => (
                <Path key={`${x} ${y}`} d={HOUSE} x={x} y={y} fill={c.ink} />
              ))}
              {HOUSES.map(({ x, y }) => (
                <Path key={`${x} ${y} openings`} d={OPENINGS} x={x} y={y} fill={c.properties} />
              ))}
            </Svg>
          </View>
        </ScreenHeader>
        <View style={styles.edges}>
          <OverlapCard lift={LIFT}>
            <View style={styles.card}>
              <Text style={[textStyles.body, styles.message, { color: c.ink }]}>{CAP_MESSAGE}</Text>
              <Button label="My requirements" onPress={() => router.replace('/requirements')} />
            </View>
          </OverlapCard>
        </View>
      </ScrollView>
      <StatusBarCover tone="properties" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  edges: { paddingHorizontal: pageEdge },
  number: { letterSpacing: -8, marginLeft: -4 },
  street: { marginTop: 18, aspectRatio: 372 / 272 },
  // Drawn 20 inside; `OverlapCard` keeps 16.
  card: { padding: 4 },
  message: { marginBottom: 18 },
});
