import { useState } from 'react';
import { router } from 'expo-router';
import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Button } from '@/features/ui/Button';
import { housePath } from '@/features/ui/housePath';
import { Icon } from '@/features/ui/Icon';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The drawn house: 680 high where it is 372 wide, its roof a quarter of the width less the corner. */
const DRAWN = { width: 372, height: 680, roof: 92 };
/** The grey house: cut-house.webp with its colour taken out, since iPhone has no grayscale filter. */
const GREY_HOUSE = require('../../../assets/pictures/house-grey.webp') as number;
const HOUSE_SHAPE = 900 / 499;

/** A requirement that can no longer be opened: an empty plot of a house, dashed, with the way back. */
export function GonePanel({ title, message }: { title: string; message: string }) {
  const c = useColors();
  const window = useWindowDimensions();
  const [size, setSize] = useState({ width: window.width - pageEdge * 2, height: 0 });
  const roof = (size.width * DRAWN.roof) / DRAWN.width;

  return (
    <View style={styles.page}>
      <View
        style={{ minHeight: (size.width * DRAWN.height) / DRAWN.width }}
        onLayout={({ nativeEvent }) => setSize(nativeEvent.layout)}
      >
        {size.height > 0 ? (
          <View
            style={styles.shape}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Svg width={size.width} height={size.height}>
              <Path
                d={housePath(size.width - 2, size.height - 2, roof, 9)}
                x={1}
                y={1}
                fill={c.propertiesPale}
                stroke={c.ink}
                strokeWidth={2}
                strokeDasharray="8 8"
              />
            </Svg>
          </View>
        ) : null}
        <View style={[styles.words, { paddingTop: roof * 0.8 }]}>
          <View style={[styles.icon, { backgroundColor: c.properties }]}>
            <Icon name="document" size={32} color={c.ink} />
          </View>
          <View accessible accessibilityRole="alert">
            <Text style={[textStyles.title, styles.title, { color: c.ink }]}>{title}</Text>
            <Text style={[textStyles.body, styles.message, { color: c.ink }]}>{message}</Text>
          </View>
        </View>
        <View style={[styles.ground, { borderColor: c.ink }]}>
          <Image
            source={GREY_HOUSE}
            style={styles.house}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        </View>
        <View style={styles.action}>
          <Button label="My requirements" onPress={() => router.replace('/requirements')} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: pageEdge, paddingTop: 56, paddingBottom: 32 },
  // Clipped as drawn: the floor's corners are round, and the dashes stop at them.
  shape: {
    position: 'absolute',
    top: 0,
    left: 0,
    overflow: 'hidden',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  words: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 24, paddingBottom: 20 },
  icon: {
    width: 64,
    height: 64,
    marginBottom: 18,
    borderRadius: 20,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { textAlign: 'center', maxWidth: 280 },
  message: { marginTop: 8, textAlign: 'center' },
  ground: { borderBottomWidth: 3, alignItems: 'center' },
  // height: undefined, or Image keeps the file's own height and ignores the ratio.
  house: { width: '97%', height: undefined, aspectRatio: HOUSE_SHAPE },
  action: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 24 },
});
