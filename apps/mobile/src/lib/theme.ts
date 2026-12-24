/**
 * The approved dark design's tokens (apps/mobile/DESIGN.md, "Tokens"), as
 * values a phone can use. Screens use these names, never a hex of their own.
 * If this file and DESIGN.md disagree, DESIGN.md wins and this file is the bug.
 *
 * The contrast test loads this under plain Node, so React Native is asked for
 * the screen's width only in the app, where Expo sets EXPO_OS.
 */
import { designScale, scaleType } from './designWidth.ts';

function screenWidth(): number {
  if (process.env.EXPO_OS === undefined) return 412;
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- a static import would break the Node test
  const { width, height } = (require('react-native') as typeof import('react-native')).Dimensions.get('window');
  return Math.min(width, height);
}

/** For the few drawn widths that must give way with the words beside them. */
export const scale = designScale(screenWidth());

/** The one palette: the app is dark only. Contrast is checked in theme.test.ts. */
const tokens = {
  /** Screen, tab bar, sticky footer, and a field inside a sheet. */
  page: '#09090B',
  /** Field, unselected chip, segmented track, sheet, card without a photo, loading block. */
  surface: '#1A1A1E',
  /** Secondary button, selected segment and tab, and an unselected chip inside a sheet. */
  raised: '#3A3A40',
  /** Main text and icons, and the fill of anything that is on. */
  ink: '#F5F5F7',
  /** Text on an `ink` fill. */
  onInk: '#09090B',
  /** Paragraphs and price units. */
  inkSoft: '#C9C9CF',
  /** Secondary lines, captions, placeholders, and the outline of a control. */
  muted: '#A6A6AD',
  /** The main button's fill, and nothing else: never text, icons, chips or badges. */
  action: '#FF5A00',
  /** Text on `action`. Never white, which is 3.1:1 there. */
  onAction: '#001722',
  /** Destructive text, error text and an error's outline. */
  danger: '#FF8A80',
  /** Behind product cut-outs. */
  productPlate: '#CFCFD4',
  /** Round buttons and small labels on a photo. */
  overPhoto: 'rgba(9, 9, 11, 0.72)',
  /** The screen behind a bottom sheet. */
  sheetScrim: 'rgba(9, 9, 11, 0.62)',
} as const;

/**
 * Names from the design before this one, so screens not rebuilt yet stay
 * readable. New code uses the names above; delete each when its last user goes.
 */
const oldNames = {
  surfaceDim: tokens.surface,
  border: tokens.raised,
  control: tokens.muted,
  placeholder: tokens.muted,
  body: tokens.inkSoft,
  /** Links are ink: the design has no orange text. */
  actionText: tokens.ink,
  actionPale: tokens.raised,
  indicator: tokens.raised,
  actionPressed: tokens.action,
  error: tokens.danger,
  errorLine: tokens.danger,
  errorPale: tokens.surface,
  /** Status is words, not colour. */
  success: tokens.ink,
  successPale: tokens.surface,
  warning: tokens.ink,
  warningPale: tokens.surface,
  white: tokens.ink,
  /** The brand mark's tile only. */
  orange: tokens.action,
  scrim: tokens.overPhoto,
  pageWash: tokens.overPhoto,
} as const;

export const colors = { ...tokens, ...oldNames } as const;

export type Palette = typeof colors;

/** Android draws pull-to-refresh as a white disc unless told otherwise. Spread onto `RefreshControl`. */
export const refreshColors = {
  colors: [colors.ink],
  progressBackgroundColor: colors.raised,
  tintColor: colors.ink,
};

/**
 * The fades over a hero photo (`PhotoHero`), each pinned to its edge of the
 * photo. They fade from the page's own colour at zero alpha: `transparent` is
 * black at zero and turns the middle of the fade grey.
 */
export const heroFades = {
  top: { height: 220, image: 'linear-gradient(rgba(9, 9, 11, 0.82), rgba(9, 9, 11, 0.55) 55%, rgba(9, 9, 11, 0))' },
  bottom: {
    height: 280,
    image: `linear-gradient(rgba(9, 9, 11, 0), rgba(9, 9, 11, 0.34) 32%, rgba(9, 9, 11, 0.86) 66%, ${tokens.page} 88%)`,
  },
} as const;

/** Over Home's own bundled photo, whose text runs top to bottom. Not strong enough for just any photo. */
export const photoScrim = 'linear-gradient(rgba(9, 9, 11, 0.62), rgba(9, 9, 11, 0.40) 42%, rgba(9, 9, 11, 0.74))';

/**
 * Manrope for headings, prices and buttons, Inter for everything else.
 * A custom face on a phone carries its weight in its name, so a style names
 * the face rather than setting fontWeight.
 */
export const fonts = {
  heading: 'Manrope_700Bold',
  headingSemibold: 'Manrope_600SemiBold',
  headingMedium: 'Manrope_500Medium',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  /** Old names. The design's heaviest Inter is 600. */
  headingBold: 'Manrope_700Bold',
  bold: 'Inter_600SemiBold',
} as const;

/** The most `display` grows. "₹1,25,000" then still fits one line on a 360 wide phone. */
export const displayMaxScale = 1.45;

/**
 * The design's type: five sizes only, 48, 28, 20, 16 and 13.
 *
 * They scale: React Native multiplies fontSize and lineHeight by the phone's
 * text-size setting. None may opt out; only one-line labels in a fixed space
 * (badges, segments) and `display` set a maximum.
 *
 * Android clips a line to its height, and the big sizes' lines are shorter than
 * their letters, which cut the tail off a last-line "g" or "y". The padding
 * makes room to draw it and the margin takes the room back.
 */
const drawnType = {
  /** Hero price or title. Two lines at most over a photo. */
  display: { fontFamily: fonts.heading, fontSize: 48, lineHeight: 52, letterSpacing: -1.92, paddingBottom: 6, marginBottom: -6 },
  /** Screen and section titles, card price, stat numbers. */
  title: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.7, paddingBottom: 4, marginBottom: -4 },
  titleLight: { fontFamily: fonts.headingMedium, fontSize: 28, lineHeight: 34, letterSpacing: -0.7, paddingBottom: 4, marginBottom: -4 },
  /** Form group title, sheet title, compact row name, price unit. */
  heading: { fontFamily: fonts.headingSemibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  headingLight: { fontFamily: fonts.headingMedium, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  /** Field labels, and a chip or segment that is off. */
  label: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 24 },
  /** A chip or segment that is on, and status words. */
  labelStrong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 24 },
  /** Grey group headings ("Settings"). */
  groupLabel: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 24 },
  button: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 24 },
  /** Small print, stat labels, dates. */
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, letterSpacing: 0.13 },
  /** The second line inside a row. */
  captionRow: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  tab: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
} as const;

const type = scaleType(drawnType, scale);

export const textStyles = {
  ...type,
  /** Old names, for screens not rebuilt yet. */
  largeTitle: type.title,
  section: type.heading,
  headline: type.labelStrong,
  subheadline: type.body,
  footnote: type.captionRow,
} as const;

/** Three corners, plus the checkbox's. */
export const radius = {
  /** Large photo, card, sheet. */
  card: 24,
  sheet: 24,
  /** Thumbnail and field. */
  control: 16,
  /** Every button, chip and pill. */
  pill: 999,
  button: 999,
  chip: 999,
  checkbox: 8,
} as const;

/** Space between a page's content and the sides of the screen. */
export const pageEdge = 20 * scale;

/** The smallest thing a finger may be asked to hit. The design uses Android's 48 on both platforms. */
export const minTouch = 48;
