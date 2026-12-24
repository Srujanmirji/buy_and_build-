import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useColors } from '@/lib/useColors';
import { Dimension } from './Dimension';

/** The awning's scallops, alternately white and navy, across the drawing's 270. */
const SCALLOPS = 11;
const EACH = 270 / SCALLOPS;

/** A shop front seen from the street, with its width and height written where they are measured. */
export function ShopFront({ width, height }: { width: string; height: string }) {
  const c = useColors();
  return (
    <View>
      <View style={styles.front}>
        <View style={styles.drawing} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Svg width="100%" height="100%" viewBox="0 0 270 198" fill="none" stroke={c.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M8 20H262V196H8Z" fill={c.page} />
            <Path d="M28 60H242V196H28Z" fill={c.propertiesPale} />
            <Path d="M28 60L70 82H200L242 60M70 82V160H200V82M28 196L70 160M242 196L200 160" strokeWidth={1.5} />
            <Path d="M0 196H270" strokeWidth={4} />
            {Array.from({ length: SCALLOPS }, (_, index) => (
              <Path key={index} d={`M${index * EACH} 8h${EACH}v33.7a${EACH / 2} ${EACH / 2} 0 0 1 -${EACH} 0Z`} fill={index % 2 === 0 ? c.page : c.ink} />
            ))}
          </Svg>
        </View>
        {/* The line for the height runs beside the doorway: from 60 to 196 of the drawing's 198. */}
        <View style={styles.side}>
          <View style={styles.above} />
          <View style={styles.doorway}>
            <Dimension isUpright label={height && `${height} ft`} />
          </View>
        </View>
      </View>
      <View style={styles.below}>
        <View style={styles.doorWidth}>
          <Dimension label={width && `${width} ft`} />
        </View>
        <View style={styles.sideRoom} />
      </View>
    </View>
  );
}

const SIDE = 56;

const styles = StyleSheet.create({
  front: { flexDirection: 'row' },
  drawing: { flex: 1, aspectRatio: 270 / 198 },
  side: { width: SIDE },
  above: { flex: 60 },
  doorway: { flex: 138 },
  below: { flexDirection: 'row', marginTop: 6 },
  // The doorway runs from 28 to 242 of 270.
  doorWidth: { flex: 1, paddingHorizontal: '8%', minHeight: 30 },
  sideRoom: { width: SIDE },
});
