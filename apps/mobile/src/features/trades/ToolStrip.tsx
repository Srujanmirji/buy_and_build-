import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Icon, type IconName } from '@/features/ui/Icon';
import { useColors } from '@/lib/useColors';

const HEIGHT = 52;
/** Where each tool sits on the wave: how far across, and how far down. */
const TOOLS: readonly { icon: IconName; left: `${number}%`; top: number }[] = [
  { icon: 'wrench', left: '12%', top: 2 },
  { icon: 'ruler', left: '35%', top: 14 },
  { icon: 'bulb', left: '57%', top: 4 },
  { icon: 'bolt', left: '79%', top: 14 },
];

/** Tools riding a soft wave, edge to edge, under the search on Services' Home. Decoration only. */
export function ToolStrip() {
  const c = useColors();
  return (
    <View
      style={styles.strip}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg
        width="100%"
        height={HEIGHT}
        viewBox="0 0 412 52"
        preserveAspectRatio="none"
        style={StyleSheet.absoluteFill}
      >
        <Path
          d="M-6 32C40 12 90 12 140 30S240 44 290 26S380 16 418 36"
          fill="none"
          stroke={c.tint}
          strokeWidth={8}
        />
      </Svg>
      {TOOLS.map(({ icon, left, top }) => (
        <View key={icon} style={[styles.tool, { left, top }]}>
          <Icon name={icon} size={24} color={c.accent} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { height: HEIGHT, marginTop: 6 },
  tool: { position: 'absolute' },
});
