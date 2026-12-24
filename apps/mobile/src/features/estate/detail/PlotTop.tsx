import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect, Text as SvgText } from 'react-native-svg';
import type { PlotDrawing } from '@buybuild/utils/listing-highlights';
import { PeakedPhotoTab } from '@/features/ui/PeakedPhotoTab';
import { PhotoLabel } from '@/features/ui/PhotoLabel';
import { fonts, radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { plotBox } from './plotBox';

/** The drawing's own units: the frame page 2 draws it on. */
const WIDE = 412;
const TALL = 480;
const DRAWN_STATUS_BAR = 40;
/** The photo starts level with the tallest plan. */
const PHOTO_TOP = 128;
/** As on `PhotoTop`, so the two page openings meet the white body the same way. */
const LIP = 40;
const DIP = 14;

/** A plot opens on its own plan and road, with the first photo beside it, in place of a full photo. */
export function PlotTop({
  drawing,
  photo,
  status,
  top,
  onPhotos,
}: {
  drawing: PlotDrawing;
  photo: string | null;
  status: string;
  top: ReactNode;
  onPhotos: () => void;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const k = width / WIDE;
  // A taller status bar than the drawn one pushes the plan down, clear of the buttons.
  const drop = Math.max(0, insets.top - DRAWN_STATUS_BAR);

  return (
    <View style={{ marginTop: process.env.EXPO_OS === 'ios' ? -insets.top : 0 }}>
      <View style={[styles.ground, { height: TALL * k + drop, backgroundColor: c.propertiesPale }]}>
        <View style={{ marginTop: drop }}>
          <Plan drawing={drawing} width={width} />
        </View>
        {photo ? (
          <Pressable
            onPress={onPhotos}
            accessibilityRole="button"
            accessibilityLabel="All photos"
            style={({ pressed }) => [
              styles.photo,
              { top: PHOTO_TOP * k + drop, width: 148 * k, height: 192 * k, backgroundColor: c.raised },
              pressed && styles.pressed,
            ]}
          >
            <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            <View style={styles.label}>
              <PhotoLabel label="All photos" />
            </View>
          </Pressable>
        ) : null}
        <View style={[styles.top, { top: insets.top + 8, left: 16 + insets.left, right: 16 + insets.right }]}>{top}</View>
        <View style={[styles.lip, { backgroundColor: c.page }]} />
        <View style={[styles.status, { left: insets.left }]}>
          <PeakedPhotoTab label={status} dip={DIP} />
        </View>
      </View>
    </View>
  );
}

function Plan({ drawing, width }: { drawing: PlotDrawing; width: number }) {
  const c = useColors();
  // With no sides given, the drawn upright shape and the area alone.
  const box = plotBox(drawing.kind === 'sized' ? drawing.breadthFt / drawing.lengthFt : 2 / 3);
  const middle = box.x + box.width / 2;
  const centre = box.y + box.height / 2;
  const sides = drawing.kind === 'sized' ? drawing : null;
  const said = [
    sides ? `${sides.breadthFt} feet wide, ${sides.lengthFt} feet deep` : null,
    `${drawing.area} square feet`,
    drawing.road,
  ]
    .filter(Boolean)
    .join(', ');
  const big = { fontFamily: fonts.headingBlack, fill: c.ink, textAnchor: 'middle' } as const;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Plan of the plot: ${said}`}>
      <Svg width={width} height={(width * TALL) / WIDE} viewBox={`0 0 ${WIDE} ${TALL}`}>
        <Rect x={0} y={352} width={WIDE} height={96} fill={c.ink} />
        <Path d={`M-8 400H${WIDE}`} stroke={c.onInk} strokeWidth={3} strokeDasharray="22 18" />
        <Rect {...box} fill={c.page} stroke={c.ink} strokeWidth={3} strokeDasharray="9 7" />
        {[0, 1].flatMap((right) =>
          [0, 1].map((low) => (
            <Rect key={`${right}${low}`} x={box.x + right * box.width - 5} y={box.y + low * box.height - 5} width={10} height={10} fill={c.ink} />
          )),
        )}
        {sides ? (
          <>
            <SvgText {...big} x={middle} y={box.y - 14} fontSize={17}>
              {`${sides.breadthFt} ft`}
            </SvgText>
            <SvgText {...big} textAnchor="start" x={box.x + box.width + 12} y={centre + 6} fontSize={17}>
              {`${sides.lengthFt} ft`}
            </SvgText>
          </>
        ) : null}
        <SvgText {...big} x={middle} y={centre + 2} fontSize={27}>
          {drawing.area}
        </SvgText>
        <SvgText x={middle} y={centre + 24} fontSize={15} fontFamily={fonts.regular} fill={c.ink} textAnchor="middle">
          square feet
        </SvgText>
        {drawing.road ? (
          <>
            <Rect x={284} y={384} width={112} height={32} fill={c.ink} />
            <SvgText {...big} fill={c.onInk} x={340} y={406} fontSize={17}>
              {drawing.road}
            </SvgText>
          </>
        ) : null}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  ground: { overflow: 'hidden' },
  photo: { position: 'absolute', right: 16, overflow: 'hidden', borderRadius: radius.card, borderCurve: 'continuous' },
  label: { position: 'absolute', left: 8, right: 8, bottom: 8 },
  top: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 8, pointerEvents: 'box-none' },
  lip: { position: 'absolute', left: 0, right: 0, bottom: -1, height: LIP, borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  status: { position: 'absolute', right: 0, bottom: LIP - DIP - 1, height: 0, pointerEvents: 'none' },
  pressed: { opacity: 0.75 },
});
