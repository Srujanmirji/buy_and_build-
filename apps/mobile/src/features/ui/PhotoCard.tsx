import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Photo, type PhotoSource } from '@/features/ui/Photo';
import { PhotoLabel } from '@/features/ui/PhotoLabel';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface PhotoCardProps {
  /** `large`: full width. `carousel`: a home in a sideways row. `project`: a new project in one. `small`: half of a two-up row. */
  size: 'large' | 'carousel' | 'project' | 'small';
  photo: PhotoSource;
  /** Already formatted. */
  price: string;
  /** Small and grey after the price: "/month". */
  priceUnit?: string;
  title: string;
  place?: string;
  /**
   * Short facts, one per line ("2,850 sq ft\nOwner"). On a large card they sit at the right;
   * on a small one the first is at the left and the last at the right.
   */
  meta?: string;
  onPress: () => void;
  /** The words on screen by default. */
  accessibilityLabel?: string;
  /** One 48 button over the top right corner, such as Save. It stays a separate target. */
  corner?: ReactNode;
  /** On a plate at the top left: "Live", "RERA registered". */
  status?: string;
}

/** Heights and widths as drawn on the 412 wide frame. */
export const CARD_HEIGHT = { large: 336, carousel: 324, project: 420, small: 252 } as const;
export const ROW_CARD_WIDTH = { carousel: 282, project: 316 } as const;
/** The icon and "No photo yet" sit this far down, clear of the words. */
const EMPTY_TOP = 34;
const PRICE = { large: textStyles.title, carousel: textStyles.titleSmall, project: textStyles.titleSmall, small: textStyles.heading };
const TITLE = { large: textStyles.labelSmall, carousel: textStyles.labelSmall, project: textStyles.rowTitle, small: textStyles.noteStrong };

/** A home or project: its photo, with price and name on a white plate over the foot. */
export function PhotoCard({ size, photo, price, priceUnit, title, place, meta, onPress, accessibilityLabel, corner, status }: PhotoCardProps) {
  const c = useColors();
  const window = useWindowDimensions();
  const isLarge = size === 'large';
  const isSmall = size === 'small';
  const spoken = [priceUnit ? `${price} ${priceUnit}` : price, title, place, meta?.replaceAll('\n', ', '), status].filter(Boolean).join(', ');
  // A carousel card leaves the next one peeking in, however narrow the phone.
  const width = isLarge || isSmall ? undefined : Math.min(ROW_CARD_WIDTH[size] * scale, window.width - pageEdge * 2 - 32);
  const small = isSmall ? textStyles.caption : textStyles.note;

  return (
    <View style={[styles.card, isSmall && styles.half, { width }]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? spoken}
        // The plate is in the flow, so large text makes the card taller instead of covering it.
        style={({ pressed }) => [styles.press, isSmall && styles.smallPress, { minHeight: CARD_HEIGHT[size] * scale }, pressed && styles.pressed]}
      >
        <Photo source={photo} emptyLabel="No photo yet" emptyTop={EMPTY_TOP} emptyColor={c.propertiesPale} iconSize={28} />
        <View style={[styles.plate, isSmall && styles.smallPlate, isLarge && styles.largePlate, { backgroundColor: c.overPhoto }]}>
          <View style={styles.words}>
            <Text style={[PRICE[size], { color: c.ink }]}>
              {price}
              {priceUnit ? <Text style={[textStyles.caption, styles.unit, { color: c.muted }]}> {priceUnit}</Text> : null}
            </Text>
            <Text style={[TITLE[size], { color: c.ink }]}>{title}</Text>
            {!isLarge && !isSmall && meta ? <Text style={[small, { color: c.ink }]}>{meta}</Text> : null}
            {place ? <Text style={[small, { color: c.muted }]}>{place}</Text> : null}
            {isSmall && meta ? (
              <View style={styles.facts}>
                {meta.split('\n').map((fact) => (
                  <Text key={fact} style={[small, { color: c.muted }]}>{fact}</Text>
                ))}
              </View>
            ) : null}
          </View>
          {isLarge && meta ? <Text style={[textStyles.note, styles.meta, { color: c.muted }]}>{meta}</Text> : null}
        </View>
      </Pressable>
      {status ? (
        <View style={styles.status} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <PhotoLabel label={status} />
        </View>
      ) : null}
      {corner ? <View style={styles.corner}>{corner}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  half: { flex: 1 },
  press: { flexGrow: 1, justifyContent: 'flex-end', padding: 10, paddingTop: 64 },
  smallPress: { padding: 8 },
  plate: { padding: 14, borderRadius: radius.control, borderCurve: 'continuous' },
  smallPlate: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.segment },
  largePlate: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', columnGap: 12, paddingHorizontal: 16, paddingTop: 12 },
  words: { flexShrink: 1 },
  unit: { letterSpacing: 0 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 8 },
  meta: { marginLeft: 'auto', textAlign: 'right' },
  status: { position: 'absolute', top: 10, left: 10, right: 64, pointerEvents: 'none' },
  corner: { position: 'absolute', top: 8, right: 8 },
  pressed: { opacity: 0.75 },
});
