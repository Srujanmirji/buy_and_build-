import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import type { SectionId } from '@/features/navigation/sections';
import { CutOut } from '@/features/ui/CutOut';
import { useReduceMotion } from '@/lib/motion';
import { colors, palettes, scale, textStyles } from '@/lib/theme';
import { Logo } from './Logo';
import { SHAPES, SPOTS } from './logoPieces';

/** One round: the pieces fly in, make the logo, and it rests before they start again. */
const ROUND_MS = 4000;
/** When the logo is whole and has settled. */
export const LOGO_MADE_MS = 0.75 * ROUND_MS;
/** The stage the pieces' places are measured on. */
const PICTURE = { width: 516, height: 230 };
/** The letters' own middle on it. */
const MIDDLE = 109;
/** Where the letters stand on it, over the pieces. */
const LETTERS = { left: 117, top: 46, width: 282 };
/** Where each section's pieces start. */
const STARTS: Record<SectionId, readonly [number, number]> = {
  materials: [145, 200],
  properties: [257, 20],
  services: [369, 200],
};
const INKS: Record<SectionId, string> = {
  materials: colors.ink,
  properties: palettes.properties.accent,
  services: palettes.services.accent,
};
/** Turns a piece's number into a different direction and distance each time, the same on every phone. */
const GOLDEN_ANGLE = 2.4;

const pieces = SPOTS.map(([x, y, size], index) => {
  const section: SectionId =
    index < SPOTS.length / 3
      ? 'materials'
      : index < (2 * SPOTS.length) / 3
        ? 'properties'
        : 'services';
  const [startX, startY] = STARTS[section];
  const angle = index * GOLDEN_ANGLE;
  const spread = 50 + ((index * 37) % 60);
  const from = { x: startX - x, y: startY - y };
  const out = { x: from.x + Math.cos(angle) * spread, y: from.y + Math.sin(angle) * spread };
  return {
    x,
    y,
    size,
    section,
    shape: SHAPES[section][index % SHAPES[section].length] ?? '',
    from,
    out,
    near: { x: out.x * 0.35 + ((index * 53) % 100) - 50, y: out.y * 0.35 - 40 },
    turn: ((index * 97) % 400) - 200,
    tilt: ((index * 11) % 33) - 16,
    delay: (index % 12) * 0.009,
  };
});
type Piece = (typeof pieces)[number];

const curve = Easing.bezier(0.35, 0.1, 0.25, 1);
const STEPS = [0.25, 0.5, 0.75, 1];

/** A curve between stops, as straight steps: a native animation takes no easing of its own. */
function eased(
  progress: Animated.Value,
  delay: number,
  stops: readonly (readonly [at: number, value: number])[],
) {
  const [first, ...rest] = stops;
  if (!first) return 0;
  const inputRange = [first[0] + delay];
  const outputRange = [first[1]];
  rest.forEach(([at, value], index) => {
    const [fromAt, fromValue] = stops[index] ?? first;
    for (const step of STEPS) {
      inputRange.push(fromAt + (at - fromAt) * step + delay);
      outputRange.push(fromValue + (value - fromValue) * curve(step));
    }
  });
  return progress.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
}

/** An unsteady line of stops, straight between them. */
const line = (progress: Animated.Value, inputRange: number[], outputRange: number[]) =>
  progress.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });

export interface LogoLoaderProps {
  /** What is being waited for, read out. */
  label?: string;
  /** The app's own opening: the house stands at the foot. */
  isOpening?: boolean;
  /** False until the app's letters have loaded, so no word shows in the phone's own. */
  hasWords?: boolean;
}

/** While the app starts or checks the sign-in: pieces of the three sections fly together into the logo. */
export function LogoLoader({
  label = 'Buy N Build is opening',
  isOpening = false,
  hasWords = true,
}: LogoLoaderProps) {
  const isReduced = useReduceMotion();
  const { height } = useWindowDimensions();
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (isReduced) return;
    progress.setValue(0);
    const round = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: ROUND_MS,
        easing: Easing.linear,
        // In a browser a native loop plays once and stops on an empty page.
        useNativeDriver: process.env.EXPO_OS !== 'web',
      }),
    );
    round.start();
    return () => round.stop();
  }, [progress, isReduced]);

  const words = isReduced ? 1 : line(progress, [0.56, 0.64, 0.92, 1], [0, 1, 1, 0]);
  const logo = isReduced
    ? null
    : {
        opacity: line(progress, [0.45, 0.53, 0.92, 1], [0, 1, 1, 0]),
        transform: [
          {
            scale: eased(progress, 0, [
              [0.53, 1],
              [0.6, 1.05],
              [0.66, 1],
            ]),
          },
        ],
      };

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
      style={[styles.page, { backgroundColor: colors.action }]}
    >
      {isOpening ? (
        <View style={styles.foot}>
          <CutOut name="houseCut" height={Math.min(210 * scale, height * 0.26)} />
          <Text
            style={[
              textStyles.label,
              styles.centre,
              { color: colors.onAction, opacity: hasWords ? 1 : 0 },
            ]}
          >
            Made for Hubli and Dharwad
          </Text>
        </View>
      ) : null}
      <View style={[styles.stage, { top: isOpening ? '38%' : '46%' }]}>
        {isReduced ? null : <Pieces progress={progress} />}
        <Animated.View style={[styles.logo, logo]}>
          <Logo width={LETTERS.width} />
          {hasWords ? (
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[textStyles.title, styles.name, { color: colors.page }]}
            >
              BUY N BUILD
            </Text>
          ) : null}
        </Animated.View>
        {isOpening && hasWords ? <Tagline opacity={words} style={styles.under} /> : null}
      </View>
      {!isOpening && hasWords ? <Tagline opacity={words} style={styles.low} /> : null}
    </View>
  );
}

function Tagline({
  opacity,
  style,
}: {
  opacity: number | Animated.AnimatedInterpolation<number>;
  style: object;
}) {
  return (
    <Animated.Text
      style={[textStyles.button, styles.centre, style, { color: colors.onAction, opacity }]}
    >
      Homes, materials and people to build
    </Animated.Text>
  );
}

function Pieces({ progress }: { progress: Animated.Value }) {
  return (
    <>
      {pieces.map((piece, index) => (
        <Flying key={index} piece={piece} progress={progress} />
      ))}
      {/* Once home they turn white, all in one drawing: a native animation cannot change a colour inside a drawing. */}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { opacity: line(progress, [0.36, 0.43, 0.49, 0.55], [0, 1, 1, 0]) },
        ]}
      >
        <Svg width={PICTURE.width} height={PICTURE.height}>
          {pieces.map(({ x, y, size, tilt, shape }, index) => (
            <G
              key={index}
              transform={`translate(${x - size / 2} ${y - size / 2}) rotate(${tilt} ${size / 2} ${size / 2}) scale(${size / 24})`}
            >
              <Path d={shape} fill={colors.page} fillRule="evenodd" />
            </G>
          ))}
        </Svg>
      </Animated.View>
    </>
  );
}

function Flying({ piece, progress }: { piece: Piece; progress: Animated.Value }) {
  const { x, y, size, section, shape, from, out, near, turn, tilt, delay } = piece;
  const path = (start: number, burst: number, close: number, home: number) =>
    eased(progress, delay, [
      [0.01, start],
      [0.13, burst],
      [0.25, close],
      [0.38, home],
    ]);
  const rotate = path(0, turn, tilt, tilt);
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: x - size / 2,
        top: y - size / 2,
        opacity: line(
          progress,
          [0.01 + delay, 0.04 + delay, 0.38 + delay, 0.44 + delay],
          [0, 1, 1, 0],
        ),
        transform: [
          { translateX: path(from.x, out.x, near.x, 0) },
          { translateY: path(from.y, out.y, near.y, 0) },
          {
            rotate:
              typeof rotate === 'number'
                ? '0deg'
                : rotate.interpolate({
                    inputRange: [-360, 360],
                    outputRange: ['-360deg', '360deg'],
                  }),
          },
          { scale: path(0.2, 1.25, 1.1, 1) },
        ],
      }}
    >
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d={shape} fill={INKS[section]} fillRule="evenodd" />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, overflow: 'hidden' },
  stage: {
    position: 'absolute',
    left: '50%',
    width: PICTURE.width,
    height: PICTURE.height,
    marginLeft: -PICTURE.width / 2,
    marginTop: -MIDDLE,
  },
  logo: { position: 'absolute', ...LETTERS },
  // Spaced to the letters' own width; the last letter's space is taken back.
  name: {
    marginTop: 14,
    marginRight: -10,
    width: LETTERS.width + 10,
    letterSpacing: 11.5,
    textAlign: 'center',
  },
  under: { position: 'absolute', left: 0, right: 0, top: PICTURE.height - 8 },
  low: { position: 'absolute', left: 0, right: 0, bottom: 96 },
  centre: { textAlign: 'center' },
  foot: { position: 'absolute', left: 16, right: 16, bottom: 34, gap: 12 },
});
