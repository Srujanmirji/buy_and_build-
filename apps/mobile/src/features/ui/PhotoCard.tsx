import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { IconName } from '@/features/ui/Icon';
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
  /** In place of the size's own drawn height; it still grows with the words. */
  height?: number;
  /** With no photo, a large picture of the kind of place beside the corner button, as Commercial draws it. */
  emptyIcon?: IconName;
  /** How far the corner button sits from the edges: 10 on a large search result. */
  cornerInset?: number;
  /** The one large card at the top of a list, as Saved draws it: a bigger price on a roomier plate. `large` only. */
  isLead?: boolean;
  /** Given when the card is a tick box: announced as one, ticked or not. */
  isChecked?: boolean;
}

/** Heights and widths as drawn on the 412 wide frame. */
export const CARD_HEIGHT = { large: 336, carousel: 324, project: 420, small: 252 } as const;
export const ROW_CARD_WIDTH = { carousel: 282, project: 316 } as const;
/** The icon and "No photo yet" sit this far down, clear of the words. */
const EMPTY_TOP = 34;
/** Past this text size the words on a large card may stack instead of sharing the row. */
const MAX_ROW_SCALE = 1.2;
/** Narrower than this, larger text leaves no room for the price beside the facts. */
const NARROW_WIDTH = 350;
/** Narrower than this, or with larger text, "No photos yet" takes two lines on half a row. */
const TWO_LINE_WIDTH = 360;
const PRICE = {
  large: textStyles.title,
  carousel: textStyles.titleSmall,
  project: textStyles.titleSmall,
  small: textStyles.price,
};
const TITLE = {
  large: textStyles.labelSmall,
  carousel: textStyles.labelSmall,
  project: textStyles.rowTitle,
  small: textStyles.noteStrong,
};

/** A home or project: its photo, with price and name on a white plate over the foot. */
export function PhotoCard({
  size,
  photo,
  price,
  priceUnit,
  title,
  place,
  meta,
  onPress,
  accessibilityLabel,
  corner,
  status,
  height = CARD_HEIGHT[size],
  emptyIcon,
  cornerInset = 8,
  isLead = false,
  isChecked,
}: PhotoCardProps) {
  const c = useColors();
  const window = useWindowDimensions();
  const isLarge = size === 'large';
  const isSmall = size === 'small';
  const spoken = [
    priceUnit ? `${price} ${priceUnit}` : price,
    title,
    place,
    meta?.replaceAll('\n', ', '),
    status,
  ]
    .filter(Boolean)
    .join(', ');
  // A carousel card leaves the next one peeking in, however narrow the phone.
  const width =
    isLarge || isSmall
      ? undefined
      : Math.min(ROW_CARD_WIDTH[size] * scale, window.width - pageEdge * 2 - 32);
  // A lead card's price is too big to hold on one line with the facts: they wrap under it when they must.
  const isRow =
    isLarge && !isLead && window.fontScale <= (window.width < NARROW_WIDTH ? 1 : MAX_ROW_SCALE);
  // The photo that would not load, which draws the same words as none.
  const [failed, setFailed] = useState<PhotoSource>(null);
  const isEmpty = !photo || photo === failed;
  const empty = emptyIcon
    ? {
        emptyLabel: 'No photos yet',
        emptyTop: 14 * scale,
        emptyRight: 44,
        emptyGap: 10,
        fallbackIcon: emptyIcon,
        iconSize: 46,
      }
    : { emptyLabel: 'No photo yet', emptyTop: EMPTY_TOP, emptyGap: 6, iconSize: 28 };
  const small = isSmall ? textStyles.caption : textStyles.note;
  // With no photo, the plate starts below the icon and its words, so the card grows before it covers them.
  const lines = !isLarge && (window.width < TWO_LINE_WIDTH || window.fontScale > 1) ? 2 : 1;
  const clear = isEmpty
    ? {
        paddingTop:
          empty.emptyTop +
          empty.iconSize +
          empty.emptyGap +
          lines * textStyles.note.lineHeight * window.fontScale +
          4,
      }
    : null;

  return (
    <View style={[styles.card, isSmall && styles.half, { width }]}>
      <Pressable
        onPress={onPress}
        accessibilityRole={isChecked === undefined ? 'button' : 'checkbox'}
        accessibilityState={isChecked === undefined ? undefined : { checked: isChecked }}
        accessibilityLabel={accessibilityLabel ?? spoken}
        // The plate is in the flow, so large text makes the card taller instead of covering it.
        style={({ pressed }) => [
          styles.press,
          isSmall && styles.smallPress,
          isLead && styles.leadPress,
          clear,
          { minHeight: height * scale },
          pressed && styles.pressed,
        ]}
      >
        <Photo source={photo} emptyColor={c.tint} {...empty} onFail={() => setFailed(photo)} />
        <View
          style={[
            styles.plate,
            isSmall && styles.smallPlate,
            isLarge && styles.largePlate,
            isLead && styles.leadPlate,
            isRow && styles.oneRow,
            { backgroundColor: c.overPhoto },
          ]}
        >
          <View style={[styles.words, isRow && styles.fill]}>
            <Text style={[isLead ? textStyles.pageTitle : PRICE[size], { color: c.ink }]}>
              {price}
              {/* "/ month" moves to a second line whole, never cut after the slash. */}
              {priceUnit ? (
                <Text
                  style={[
                    isLarge ? textStyles.note : textStyles.caption,
                    styles.unit,
                    { color: c.muted },
                  ]}
                >
                  {' '}
                  {priceUnit.replaceAll(' ', '\u00A0')}
                </Text>
              ) : null}
            </Text>
            <Text style={[isLead ? textStyles.label : TITLE[size], { color: c.ink }]}>{title}</Text>
            {!isLarge && !isSmall && meta ? (
              <Text style={[small, { color: c.ink }]}>{meta}</Text>
            ) : null}
            {place ? (
              <Text style={[isLead ? textStyles.bodySmall : small, { color: c.muted }]}>
                {place}
              </Text>
            ) : null}
            {isSmall && meta ? (
              <View style={styles.facts}>
                {meta.split('\n').map((fact) => (
                  <Text key={fact} style={[small, { color: c.muted }]}>
                    {fact}
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
          {isLarge && meta ? (
            <Text style={[textStyles.note, styles.meta, { color: c.muted }]}>{meta}</Text>
          ) : null}
        </View>
      </Pressable>
      {status ? (
        <View
          style={styles.status}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <PhotoLabel label={status} />
        </View>
      ) : null}
      {corner ? (
        <View style={[styles.corner, { top: cornerInset, right: cornerInset }]}>{corner}</View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  half: { flex: 1 },
  press: { flexGrow: 1, justifyContent: 'flex-end', padding: 10, paddingTop: 64 },
  smallPress: { padding: 8 },
  leadPress: { paddingHorizontal: 8, paddingBottom: 8 },
  plate: { padding: 14, borderRadius: radius.control, borderCurve: 'continuous' },
  smallPlate: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.control },
  largePlate: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    columnGap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  leadPlate: {
    paddingTop: 14,
    paddingHorizontal: 18,
    paddingBottom: 16,
    borderRadius: radius.control,
  },
  oneRow: { flexWrap: 'nowrap' },
  words: { flexShrink: 1 },
  fill: { flex: 1 },
  unit: { letterSpacing: 0 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 8 },
  meta: { marginLeft: 'auto', textAlign: 'right' },
  status: { position: 'absolute', top: 10, left: 10, right: 64, pointerEvents: 'none' },
  corner: { position: 'absolute' },
  pressed: { opacity: 0.75 },
});
