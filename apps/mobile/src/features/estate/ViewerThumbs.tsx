import { useCallback, useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type LayoutRectangle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlanImage } from '@/features/estate/PlanImage';
import type { LabelledPhoto } from '@/features/estate/listingDisplay';
import { Photo } from '@/features/ui/Photo';
import { smallCopy } from '@/lib/images';
import { colors, fonts, pageEdge, radius, scale, textStyles } from '@/lib/theme';

/** The strips under the full-screen viewer (boards PhotoViewer and FloorPlanView): a thumb for each photo or plan. */

const PHOTO_THUMB = { width: 58 * scale, chosen: 99 * scale, height: 168, gap: 10 };
const PLAN_THUMB = { gap: 12, shape: 180 / 148 };

interface ThumbsProps {
  current: number;
  onPick: (index: number) => void;
}

export function PhotoThumbs({
  photos,
  current,
  onPick,
  size = PHOTO_THUMB,
}: ThumbsProps & { photos: LabelledPhoto[]; size?: { width: number; chosen: number; height: number } }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const strip = useRef<ScrollView>(null);
  const spots = useRef<LayoutRectangle[]>([]);
  const stripWidth = useRef(0);
  // Keep the chosen thumb in the middle of the strip, or as near as its ends allow.
  // Measured, not summed: a long room name widens its column.
  const centre = useCallback(() => {
    const spot = spots.current[current];
    if (!spot) return;
    const x = Math.min(spot.x + spot.width / 2 - width / 2, stripWidth.current - width);
    strip.current?.scrollTo({ x: Math.max(0, x), animated: false });
  }, [current, width]);
  useEffect(centre, [centre]);

  return (
    <ScrollView
      ref={strip}
      // The first scroll has to wait until the thumbs are laid out.
      onContentSizeChange={(contentWidth) => {
        stripWidth.current = contentWidth;
        centre();
      }}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.photoStrip}
      contentContainerStyle={[styles.photoThumbs, { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }]}
      accessibilityLabel="All photos"
    >
      {photos.map((photo, i) => {
        const isChosen = i === current;
        const thumbWidth = isChosen ? size.chosen : size.width;
        return (
          <Pressable
            key={photo.uri}
            onPress={() => onPick(i)}
            onLayout={({ nativeEvent }) => {
              spots.current[i] = nativeEvent.layout;
              if (isChosen) centre();
            }}
            accessibilityRole="button"
            accessibilityLabel={[photo.label, `Photo ${i + 1} of ${photos.length}`].filter(Boolean).join(', ')}
            accessibilityState={{ selected: isChosen }}
            style={({ pressed }) => [styles.thumbColumn, { minWidth: thumbWidth }, pressed && styles.pressed]}
          >
            <View style={[styles.photoThumb, { width: thumbWidth, height: size.height }, isChosen && styles.ring]}>
              <Photo source={smallCopy(photo.uri)} />
            </View>
            {photo.label ? (
              <Text style={[textStyles.caption, styles.thumbLabel, isChosen && styles.thumbChosen, { color: colors.ink }]}>
                {/* One word to a line, as drawn: a column then widens for a long word and never splits it. */}
                {isChosen ? photo.label : photo.label.replaceAll(' ', '\n')}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Two fill the row, as drawn; more scroll. */
export function PlanThumbs({ plans, current, onPick }: ThumbsProps & { plans: LabelledPhoto[] }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const thumb = (width - insets.left - insets.right - 2 * pageEdge - PLAN_THUMB.gap) / 2;
  const strip = useRef<ScrollView>(null);
  useEffect(() => {
    strip.current?.scrollTo({ x: Math.max(0, (current - 0.5) * (thumb + PLAN_THUMB.gap)), animated: false });
  }, [current, thumb]);
  if (plans.length < 2) return null;

  return (
    <ScrollView
      ref={strip}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.planStrip}
      contentContainerStyle={[styles.planThumbs, { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }]}
      accessibilityLabel="All floor plans"
    >
      {plans.map((plan, i) => (
        <Pressable
          key={plan.uri}
          onPress={() => onPick(i)}
          accessibilityRole="button"
          accessibilityLabel={`Show floor plan ${i + 1}`}
          accessibilityState={{ selected: i === current }}
          style={({ pressed }) => [
            styles.planThumb,
            { width: thumb, height: thumb / PLAN_THUMB.shape },
            i === current && styles.planChosen,
            pressed && styles.pressed,
          ]}
        >
          <PlanImage uri={smallCopy(plan.uri)} style={styles.thumbDrawing} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pressed: { transform: [{ scale: 0.97 }] },
  // The ring stands 5 outside the thumb; the strip keeps that much room round it.
  photoStrip: { marginTop: 23 },
  photoThumbs: { gap: PHOTO_THUMB.gap, paddingVertical: 5, alignItems: 'flex-start' },
  thumbColumn: { alignItems: 'center' },
  photoThumb: { height: PHOTO_THUMB.height, marginBottom: 9, borderRadius: radius.control, borderCurve: 'continuous', overflow: 'hidden' },
  ring: { boxShadow: `0 0 0 2px ${colors.page}, 0 0 0 5px ${colors.ink}` },
  // The words may run into the gap either side before the column has to widen.
  thumbLabel: { marginHorizontal: -PHOTO_THUMB.gap / 2, fontFamily: fonts.medium, textAlign: 'center' },
  thumbChosen: { fontFamily: fonts.bold },
  planStrip: { marginTop: 22 },
  planThumbs: { gap: PLAN_THUMB.gap },
  planThumb: { padding: 12, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.tile, borderCurve: 'continuous' },
  thumbDrawing: { flex: 1, width: '100%' },
  planChosen: { borderWidth: 3, borderColor: colors.ink },
});
