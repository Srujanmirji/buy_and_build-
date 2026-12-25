/**
 * Page 2 "Brand colours", the approved light design's tokens (apps/mobile/DESIGN.md, "Tokens"), as
 * values a phone can use. Screens use these names, never a hex of their own.
 * If this file and DESIGN.md disagree, DESIGN.md wins and this file is the bug.
 *
 * The contrast test loads this under plain Node, so React Native is asked for
 * the screen's width only in the app, where Expo sets EXPO_OS.
 */
import { designScale, scaleType } from './designWidth.ts';

/** The phone's narrow side, and how many pixels it has to a unit. */
function screen(): { width: number; pixelRatio: number } {
  if (process.env.EXPO_OS === undefined) return { width: 412, pixelRatio: 1 };
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- a static import would break the Node test
  const { width, height, scale: pixelRatio } = (require('react-native') as typeof import('react-native')).Dimensions.get('window');
  return { width: Math.min(width, height), pixelRatio };
}

const { width: screenWidth, pixelRatio } = screen();

/** For the few drawn widths that must give way with the words beside them. */
export const scale = designScale(screenWidth);

/** The one palette: the app is light only. Contrast is checked in theme.test.ts. */
export const colors = {
  /** Screen, card, sheet, unselected chip, tab bar. */
  page: '#FFFFFF',
  /** Off-white: a section home's ground, a field's fill, a loading block. */
  surface: '#F5F6F8',
  /** Selected tab, close button in a sheet, disabled button. Never under `muted` text (4.0:1). */
  raised: '#E5E7EB',
  /** Card borders and dividers. Decoration only: too faint to mark a control. */
  line: '#E5E7EB',
  /** The outline of anything you type in or choose: 3:1 on page, surface and the blue tint. */
  controlLine: '#868F9E',
  /** Navy: words, icons, the fill of anything that is on, the Sell/Search/Interests tile. */
  ink: '#0B2533',
  /** Words on an `ink` fill. */
  onInk: '#FFFFFF',
  /** Slate: secondary lines, captions, placeholders. */
  muted: '#667085',
  /** The main button's fill, and nothing else: never text, icons, chips or badges. */
  action: '#FF5A00',
  /** Words on `action`. Never white, which is 3.1:1 there. */
  onAction: '#0B2533',
  /** Destructive words, error words and an error's outline. */
  danger: '#B3261E',
  dangerPale: '#FCEDEB',
  /** Properties blue, always under `ink` words; its tint is the default page header. */
  properties: '#0EA5E9',
  propertiesPale: '#EDF8FF',
  /** The two middle budget bars, between the tint and the blue. */
  propertiesStep1: '#CFEBFB',
  propertiesStep2: '#9FDBF6',
  materials: '#F5B82E',
  materialsPale: '#FEF6E3',
  services: '#10B981',
  servicesPale: '#EAF7F1',
  /** Behind product cut-outs. */
  productPlate: '#F5F6F8',
  /** Buttons and labels on a photo are solid white, so any photo is safe behind them. */
  overPhoto: '#FFFFFF',
  /** The screen behind a bottom sheet. */
  sheetScrim: 'rgba(11, 37, 51, 0.52)',
} as const;

export type Palette = typeof colors;

/** Navy-tinted shadows, for things that float. An ordinary card is flat with a `line` border. */
export const shadows = {
  card: '0 10px 28px rgba(11, 37, 51, 0.16)',
  search: '0 6px 18px rgba(11, 37, 51, 0.14)',
  tabBar: '0 8px 24px rgba(11, 37, 51, 0.14)',
  tabTile: '0 8px 24px rgba(11, 37, 51, 0.22)',
  stickyAction: '0 -8px 24px rgba(11, 37, 51, 0.12)',
} as const;

/** Android draws pull-to-refresh as a white disc unless told otherwise. Spread onto `RefreshControl`. */
export const refreshColors = {
  colors: [colors.ink],
  progressBackgroundColor: colors.page,
  tintColor: colors.ink,
};

/**
 * Manrope for headings, prices and buttons, Inter for everything else.
 * A custom face on a phone carries its weight in its name, so a style names
 * the face rather than setting fontWeight.
 */
export const fonts = {
  headingBlack: 'Manrope_800ExtraBold',
  heading: 'Manrope_700Bold',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

/** The most `display` grows. "₹1,25,000" then still fits one line on a 360 wide phone. */
export const displayMaxScale = 1.45;

/** The most a word on a fixed-width picture tile grows. "Commercial" and "Materials" then stay whole. */
export const tileLabelMaxScale = 1.3;

/** Past this text size, words and the button beside them stand one above the other. */
export const stackFromScale = 1.35;

/**
 * The most `bigNumber` grows: "5 people" then stays on one line at 360 wide,
 * and "12 people" on the drawn 412.
 */
export const bigNumberMaxScale = 1.15;

/**
 * Page 2's type: twelve sizes only, 76, 46, 40, 34, 28, 24, 21, 19, 16, 15, 14 and 13.
 *
 * They scale: React Native multiplies fontSize and lineHeight by the phone's
 * text-size setting. None may opt out; only one-line labels in a fixed space
 * (badges, segments, tabs, an empty search field's hint), `display` and
 * `bigNumber` set a maximum.
 *
 * Android clips a line to its height, and the big sizes' lines are shorter than
 * their letters, which cut the tail off a last-line "g" or "y". The padding
 * makes room to draw it and the margin takes the room back; `wholePixels` says
 * why the room must be a whole number of pixels.
 *
 * iPhone reuses a field's box, letter spacing included, so the styles worn by
 * fields say 0: left out, a search hint wears the sign-in number's tight letters.
 */
const drawnType = {
  /** One huge count: at the top of Sell, and the reveals left on Numbers you have revealed. Cap it with `bigNumberMaxScale`. */
  bigNumber: { fontFamily: fonts.headingBlack, fontSize: 76, lineHeight: 84, letterSpacing: -4.18, paddingBottom: 8, marginBottom: -8 },
  /** A property's own price, and one big number on a page. */
  display: { fontFamily: fonts.headingBlack, fontSize: 46, lineHeight: 50, letterSpacing: -1.84, paddingBottom: 6, marginBottom: -6 },
  /** The headline that asks a guest to sign in: Saved and Sell. */
  headline: { fontFamily: fonts.headingBlack, fontSize: 40, lineHeight: 44, letterSpacing: -1.8, paddingBottom: 5, marginBottom: -5 },
  /** The title of a page in its tinted header, and Home's headline. */
  pageTitle: { fontFamily: fonts.headingBlack, fontSize: 34, lineHeight: 38, letterSpacing: -1.19, paddingBottom: 5, marginBottom: -5 },
  /** Card price on a large card, state panel title, stat numbers. */
  title: { fontFamily: fonts.headingBlack, fontSize: 28, lineHeight: 34, letterSpacing: -0.84, paddingBottom: 4, marginBottom: -4 },
  /** Section title on a page, sheet title. */
  titleSmall: { fontFamily: fonts.headingBlack, fontSize: 24, lineHeight: 30, letterSpacing: -0.6, paddingBottom: 3, marginBottom: -3 },
  /** Card title, form group title. */
  heading: { fontFamily: fonts.headingBlack, fontSize: 21, lineHeight: 28, letterSpacing: -0.42, paddingBottom: 3, marginBottom: -3 },
  /** The price on a small card, and how many results a search found. Nothing else. */
  price: { fontFamily: fonts.headingBlack, fontSize: 19, lineHeight: 25, letterSpacing: -0.57, paddingBottom: 3, marginBottom: -3 },
  /** Row and tile titles in the heading face. */
  rowTitle: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 22, letterSpacing: 0 },
  button: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 20 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22, letterSpacing: 0 },
  /** Field labels, chips, links and the value in a fact row. */
  label: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, letterSpacing: 0 },
  bodySmall: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, letterSpacing: 0 },
  labelSmall: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21 },
  note: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  noteStrong: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  /** Small print, dates. */
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  captionStrong: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  tab: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 16 },
} as const;

export const textStyles = scaleType(drawnType, scale, pixelRatio);

export const radius = {
  /** Card, photo, panel. */
  card: 18,
  /** The top corners of a bottom sheet. */
  sheet: 26,
  /** The floating tab bar and its tile. */
  bar: 20,
  /** The selected tab, the search field on a home. */
  tile: 16,
  /** Button, chip, field, icon button, choice row, thumbnail. */
  control: 14,
  /** An item inside a segmented track, and a label on a photo. */
  segment: 12,
  badge: 10,
  checkbox: 8,
  /** Round things only: a switch, a dot, a count. */
  pill: 999,
} as const;

/** Space between a page's content and the sides of the screen. */
export const pageEdge = 20 * scale;

/** The smallest thing a finger may be asked to hit. The design uses Android's 48 on both platforms. */
export const minTouch = 48;
