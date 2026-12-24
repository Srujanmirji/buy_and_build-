import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { Button } from '@/features/ui/Button';
import { housePath } from '@/features/ui/housePath';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface Props {
  /** `empty`: a street of houses not yet built. `noMatch`: a house looked for under a glass. */
  kind: 'empty' | 'noMatch';
  title: string;
  message: string;
  action?: { label: string; onPress: () => void };
}

/** The drawings' own three dashed houses: left edge, peak's height, width. */
const STREET = [
  { x: 16, y: 124, width: 96 },
  { x: 120, y: 30, width: 132 },
  { x: 260, y: 92, width: 96 },
];
const FLOOR = 268;
const LOOKED_FOR =
  'M118 190V111Q118 102 128 96.4L163 77Q172 72 181 77L216 96.4Q226 102 226 111V190Z';

function Street() {
  const c = useColors();
  return (
    <Svg width="100%" height="100%" viewBox="0 0 372 270">
      {STREET.map(({ x, y, width }) => (
        <Path
          key={x}
          d={housePath(width, FLOOR - y, width / 4, 9)}
          x={x}
          y={y}
          fill={c.page}
          stroke={c.ink}
          strokeWidth={2}
          strokeDasharray="7 7"
        />
      ))}
      <Path d="M0 268.5H372" stroke={c.ink} strokeWidth={3} />
    </Svg>
  );
}

function Glass() {
  const c = useColors();
  return (
    <Svg width="100%" height="100%" viewBox="0 0 372 300">
      <Path d="M243 207l58 58" stroke={c.ink} strokeWidth={26} strokeLinecap="round" />
      <Circle cx={172} cy={136} r={104} fill={c.page} stroke={c.ink} strokeWidth={10} />
      <Path
        d={LOOKED_FOR}
        fill="none"
        stroke={c.ink}
        strokeWidth={3}
        strokeDasharray="3 9"
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Nothing on the board: a tinted picture over the words. */
export function BoardNothing({ kind, title, message, action }: Props) {
  const c = useColors();
  return (
    <View style={[styles.page, kind === 'empty' && styles.lower]}>
      <View style={[styles.panel, { backgroundColor: c.propertiesPale }]}>
        <View
          style={kind === 'empty' ? styles.street : styles.glass}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {kind === 'empty' ? <Street /> : <Glass />}
        </View>
        <View style={[styles.words, { backgroundColor: c.page }]}>
          <Text
            style={[textStyles.title, styles.centre, { color: c.ink }]}
            accessibilityRole="header"
          >
            {title}
          </Text>
          <Text style={[textStyles.body, styles.centre, styles.message, { color: c.ink }]}>
            {message}
          </Text>
          {action ? (
            <View style={styles.action}>
              <Button label={action.label} onPress={action.onPress} />
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: pageEdge, paddingTop: 24 },
  lower: { paddingTop: 28 },
  panel: { overflow: 'hidden', borderRadius: 24, borderCurve: 'continuous' },
  street: { marginTop: 36, aspectRatio: 372 / 270 },
  glass: { marginTop: 24, marginBottom: 8, aspectRatio: 372 / 300 },
  words: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 24 },
  centre: { textAlign: 'center' },
  message: { marginTop: 8 },
  action: { marginTop: 18 },
});
