import { useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { Button } from '@/features/ui/Button';
import { housePath } from '@/features/ui/housePath';
import { Icon } from '@/features/ui/Icon';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The two drawings of My listings with nothing to list (boards ListingsEmpty, ListingsNoMatch). */

/** The house not built yet: a dashed outline, and the way to post. */
export function NothingPosted({ onPost }: { onPost: () => void }) {
  const c = useColors();
  const window = useWindowDimensions();
  const [size, setSize] = useState({ width: window.width - pageEdge * 2, height: 0 });

  return (
    <View style={styles.house} onLayout={({ nativeEvent }) => setSize(nativeEvent.layout)}>
      {size.height > 0 ? (
        <View
          style={styles.shape}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Svg width={size.width} height={size.height}>
            <G x={1} y={1}>
              <Path
                d={housePath(size.width - 2, size.height - 2, Math.round(size.width * 0.27), 10)}
                fill={c.propertiesPale}
                stroke={c.ink}
                strokeWidth={2}
                strokeDasharray="9 8"
                strokeLinejoin="round"
              />
            </G>
          </Svg>
        </View>
      ) : null}
      <View style={[styles.plus, { backgroundColor: c.properties }]}>
        <Icon name="plus" size={48} color={c.ink} />
      </View>
      <Text
        style={[textStyles.title, styles.centre, styles.houseTitle, { color: c.ink }]}
        accessibilityRole="header"
      >
        Nothing posted yet
      </Text>
      <Text style={[textStyles.body, styles.centre, styles.line, { color: c.ink }]}>
        Post a property and it shows here, with how many people asked about it.
      </Text>
      <View style={styles.action}>
        <Button label="Post a property" onPress={onPost} />
      </View>
    </View>
  );
}

/** A filter with nothing in it: the key on its house tag, what it means, and Show all. */
export function NoneInFilter({
  title,
  message,
  onShowAll,
}: {
  title: string;
  message: string;
  onShowAll: () => void;
}) {
  const c = useColors();
  return (
    <View style={[styles.card, { backgroundColor: c.page, borderColor: c.line }]}>
      <KeyTag />
      <View style={styles.words}>
        <Text
          style={[textStyles.title, styles.centre, { color: c.ink }]}
          accessibilityRole="header"
        >
          {title}
        </Text>
        <Text style={[textStyles.body, styles.centre, styles.line, { color: c.ink }]}>
          {message}
        </Text>
        <View style={styles.showAll}>
          <Button label="Show all" onPress={onShowAll} />
        </View>
      </View>
    </View>
  );
}

function KeyTag() {
  const c = useColors();
  return (
    <View
      style={[styles.drawing, { backgroundColor: c.propertiesPale }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width="100%" height="100%" viewBox="0 0 372 262">
        <Path d="M186 0V44" stroke={c.ink} strokeWidth={3} />
        <G transform="translate(167 80) rotate(26)">
          <Path
            d="M0 -18 L66 26 V104 Q66 114 56 114 H-56 Q-66 114 -66 104 V26 Z"
            fill={c.properties}
            stroke={c.ink}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
          <Path d="M-17 114V76H17V114" fill={c.page} stroke={c.ink} strokeWidth={2.5} />
          <Circle cx={0} cy={4} r={7} fill={c.propertiesPale} stroke={c.ink} strokeWidth={2.5} />
        </G>
        <G transform="translate(206 78) rotate(-38)">
          <Path
            fill={c.ink}
            fillRule="evenodd"
            d="M0 -10a27 27 0 0 1 9 52.500V126l-9 10-9-10v-9l8-7-8-7v-10l8-7-8-7V42.500A27 27 0 0 1 0 -10zm0 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16z"
          />
        </G>
        <Circle cx={186} cy={66} r={22} fill="none" stroke={c.ink} strokeWidth={5} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  house: { minHeight: 486, alignItems: 'center', paddingTop: 96, paddingHorizontal: 28, paddingBottom: 28 },
  shape: { position: 'absolute', top: 0, left: 0, pointerEvents: 'none' },
  plus: {
    width: 96,
    height: 96,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  houseTitle: { marginTop: 26 },
  centre: { textAlign: 'center' },
  line: { marginTop: 8 },
  action: { alignSelf: 'stretch', marginTop: 'auto', paddingTop: 24 },
  card: { overflow: 'hidden', borderWidth: 1, borderRadius: 24, borderCurve: 'continuous' },
  drawing: { width: '100%', aspectRatio: 372 / 262 },
  words: { paddingTop: 22, paddingHorizontal: 20, paddingBottom: 20 },
  showAll: { marginTop: 20 },
});
