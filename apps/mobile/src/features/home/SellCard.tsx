import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Button } from '@/features/ui/Button';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** A low house with rounded feet, outlined in navy: the peak 1 from the top, the shoulders at 56. */
function outline(width: number, height: number): string {
  const half = width / 2;
  const right = width - 1;
  const floor = height - 1;
  return [
    `M1 ${floor - 17} V65 Q1 56 11 53`,
    `L${half - 9} 3.7 Q${half} 1 ${half + 9} 3.7`,
    `L${width - 11} 53 Q${right} 56 ${right} 65`,
    `V${floor - 17} Q${right} ${floor} ${right - 17} ${floor}`,
    `H18 Q1 ${floor} 1 ${floor - 17} Z`,
  ].join(' ');
}

/** "Selling or renting out?", in a house drawn to the size its words take. */
export function SellCard() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [size, setSize] = useState({ width: window.width - pageEdge * 2, height: 0 });

  return (
    <View style={[styles.section, { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }]}>
      <View style={styles.card} onLayout={({ nativeEvent }) => setSize(nativeEvent.layout)}>
        {size.height > 0 ? (
          <View style={styles.shape} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Svg width={size.width} height={size.height}>
              <Path d={outline(size.width, size.height)} fill={c.page} stroke={c.ink} strokeWidth={1.5} />
            </Svg>
          </View>
        ) : null}
        <Text accessibilityRole="header" style={[textStyles.titleSmall, styles.centre, { color: c.ink }]}>
          Selling or renting out?
        </Text>
        <Text style={[textStyles.bodySmall, styles.centre, styles.words, { color: c.muted }]}>
          Post your property free. Buyers ask you directly.
        </Text>
        <Button label="Post a property" variant="secondary" onPress={() => router.push('/sell')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: 36 },
  card: { paddingTop: 62, paddingHorizontal: 20, paddingBottom: 20 },
  shape: { position: 'absolute', top: 0, left: 0, pointerEvents: 'none' },
  centre: { textAlign: 'center' },
  words: { marginTop: 6, marginBottom: 16 },
});
