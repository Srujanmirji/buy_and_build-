/**
 * The approved design's tokens, light and dark (apps/mobile/DESIGN.md, "Tokens"), as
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
  const { Dimensions } = require('react-native') as typeof import('react-native');
  const { width, height, scale: pixelRatio } = Dimensions.get('window');
  return { width: Math.min(width, height), pixelRatio };
}

const { width: screenWidth, pixelRatio } = screen();

/** For the few drawn widths that must give way with the words beside them. */
export const scale = designScale(screenWidth);

/** What changes from one section to the next. Everything else is the same everywhere. */
interface SectionColors {
  /** The main button's fill, the selected tab, a progress bar. Words on it are `onAction`. */
  action: string;
  onAction: string;
  /** The bar at the top of a screen, status bar included. White outside the three sections. */
  header: string;
  onHeader: string;
  /** Under words on `header`: an unselected section tab. */
  headerTab: string;
  /** A chosen pill, a soft button, the ground of a picture cut-out. Words on it are `ink`. */
  tint: string;
  /** The deeper of two tints: a progress track, the middle budget bars. */
  tintStrong: string;
  /** The outline of anything chosen, and small icons. Never small words on `tint`. */
  accent: string;
  /** The ground of a screen, under its cards. */
  surface: string;
  /** Behind a product's photo, which has a white ground of its own: light in both themes. */
  plate: string;
}

/** Contrast is checked in theme.test.ts for every section, light and dark. */
const shared = {
  /** Card, sheet, tab bar, unselected pill, field. */
  page: '#FFFFFF',
  /** A quiet button, a disabled button, a loading block. */
  raised: '#E4E4E0',
  /** Dividers. Decoration only: too faint to mark a control. */
  line: '#E4E4E0',
  /** The outline of anything you type in or choose: 3:1 on white and on every ground. */
  controlLine: '#868680',
  /** Words, icons, and the fill of a dark button. */
  ink: '#171717',
  /** Words on an `ink` fill. */
  onInk: '#FFFFFF',
  /** A large card that stands out from the white ones, its words, its small print and its dividers. */
  board: '#171717',
  onBoard: '#FFFFFF',
  onBoardMuted: '#E4E4E0',
  boardLine: '#5F5F5A',
  /** Secondary lines, captions, placeholders. */
  muted: '#5F5F5A',
  /** Destructive words, error words and an error's outline. */
  danger: '#A61B1B',
  dangerPale: '#FCE9E9',
  /** Done, and "Verified by Buy N Build". */
  good: '#0B6B43',
  goodPale: '#DDF1E6',
  /** Under `ink`: waiting on the person, as a plan on hold. */
  waitPale: '#FFE08A',
  /** Buttons and labels on a photo are solid white, so any photo is safe behind them. */
  overPhoto: '#FFFFFF',
  /** The screen behind a bottom sheet. */
  sheetScrim: 'rgba(23, 23, 23, 0.55)',
} as const;

const ORANGE = '#FF5A00';

/** `neutral` is for screens outside the three sections: sign in, welcome, support, Premium. */
const sectionColors = {
  neutral: {
    action: ORANGE,
    onAction: '#171717',
    header: '#FFFFFF',
    onHeader: '#171717',
    headerTab: '#EDEDE9',
    tint: '#FFE3D3',
    tintStrong: '#FFC4A1',
    accent: '#C24400',
    surface: '#F4F4F2',
    plate: '#FFE3D3',
  },
  properties: {
    action: '#0F5F94',
    onAction: '#FFFFFF',
    header: '#0F5F94',
    onHeader: '#FFFFFF',
    headerTab: '#3175A3',
    tint: '#D2E7F5',
    tintStrong: '#9FC9E6',
    accent: '#0F5F94',
    surface: '#EFF5FA',
    plate: '#D2E7F5',
  },
  materials: {
    action: ORANGE,
    onAction: '#171717',
    header: ORANGE,
    onHeader: '#171717',
    headerTab: '#E35203',
    tint: '#FFE3D3',
    tintStrong: '#FFC4A1',
    accent: '#C24400',
    surface: '#F6F3F0',
    plate: '#FFE3D3',
  },
  services: {
    action: '#0B6B4F',
    onAction: '#FFFFFF',
    header: '#0B6B4F',
    onHeader: '#FFFFFF',
    headerTab: '#2D8068',
    tint: '#D3EEDF',
    tintStrong: '#A3D6BC',
    accent: '#0B6B4F',
    surface: '#F0F6F2',
    plate: '#D3EEDF',
  },
} as const satisfies Record<string, SectionColors>;

type SharedColors = Readonly<Record<keyof typeof shared, string>>;

/** The website's dark theme: navy ground, lighter navy cards. */
const darkShared: SharedColors = {
  page: '#152B39',
  raised: '#223D4C',
  line: '#274250',
  controlLine: '#7C96A4',
  ink: '#EAF1F5',
  onInk: '#0B1B26',
  board: '#2C4C60',
  onBoard: '#EAF1F5',
  onBoardMuted: '#C3D1D9',
  boardLine: '#4F7083',
  muted: '#A7B8C2',
  danger: '#FF9D94',
  dangerPale: '#4A262A',
  good: '#6FD3A0',
  goodPale: '#173F30',
  waitPale: '#54420F',
  overPhoto: '#152B39',
  sheetScrim: 'rgba(3, 10, 15, 0.7)',
};

const DARK_SURFACE = '#0B1B26';

const darkSectionColors = {
  neutral: {
    action: ORANGE,
    onAction: '#171717',
    header: '#152B39',
    onHeader: '#EAF1F5',
    headerTab: '#223D4C',
    tint: '#4B2B1A',
    tintStrong: '#6B3D24',
    accent: '#FF8F52',
    surface: DARK_SURFACE,
    plate: '#E8DAD1',
  },
  properties: {
    action: '#2676AC',
    onAction: '#FFFFFF',
    header: '#0E4A73',
    onHeader: '#FFFFFF',
    headerTab: '#2A648C',
    tint: '#1D4358',
    tintStrong: '#2A5D79',
    accent: '#7CC3E3',
    surface: DARK_SURFACE,
    plate: '#CBDCE8',
  },
  materials: {
    action: ORANGE,
    onAction: '#171717',
    header: '#8F3606',
    onHeader: '#FFFFFF',
    headerTab: '#A8501F',
    tint: '#4B2B1A',
    tintStrong: '#6B3D24',
    accent: '#FF8F52',
    surface: DARK_SURFACE,
    plate: '#E8DAD1',
  },
  services: {
    action: '#1F7A5B',
    onAction: '#FFFFFF',
    header: '#0B4F3B',
    onHeader: '#FFFFFF',
    headerTab: '#2A6B57',
    tint: '#173F30',
    tintStrong: '#235C46',
    accent: '#6FD3A0',
    surface: DARK_SURFACE,
    plate: '#CDE0D5',
  },
} as const satisfies Record<keyof typeof sectionColors, SectionColors>;

export type ThemeName = keyof typeof sectionColors;
export type Scheme = 'light' | 'dark';
export type Palette = SharedColors & Readonly<SectionColors>;

const withShared = (
  all: SharedColors,
  sections: Readonly<Record<ThemeName, SectionColors>>,
): Readonly<Record<ThemeName, Palette>> => ({
  neutral: { ...all, ...sections.neutral },
  properties: { ...all, ...sections.properties },
  materials: { ...all, ...sections.materials },
  services: { ...all, ...sections.services },
});

/** A screen reads its own through `useColors()`. */
export const palettes: Readonly<Record<Scheme, Readonly<Record<ThemeName, Palette>>>> = {
  light: withShared(shared, sectionColors),
  dark: withShared(darkShared, darkSectionColors),
};

/** Only things that float have one. An ordinary card is flat white on the tinted ground. */
export const shadows = {
  card: '0 6px 24px rgba(23, 23, 23, 0.12)',
  search: '0 4px 14px rgba(23, 23, 23, 0.10)',
  tabBar: '0 6px 24px rgba(23, 23, 23, 0.18)',
  stickyAction: '0 -4px 20px rgba(23, 23, 23, 0.10)',
} as const;

/**
 * Onest throughout. A custom face on a phone carries its weight in its name, so
 * a style names the face rather than setting fontWeight.
 */
export const fonts = {
  regular: 'Onest_400Regular',
  medium: 'Onest_500Medium',
  semibold: 'Onest_600SemiBold',
  bold: 'Onest_700Bold',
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
 * Page 4's type: 28, 24, 21, 19, 18, 17, 16, 15, 14 and 12.
 *
 * They scale: React Native multiplies fontSize and lineHeight by the phone's
 * text-size setting. None may opt out; only one-line labels in a fixed space
 * (badges, segments, tabs, an empty search field's hint), `display` and
 * `bigNumber` set a maximum.
 *
 * iPhone reuses a field's box, letter spacing included, so the styles worn by
 * fields say 0: left out, a search hint wears another field's tight letters.
 */
const drawnType = {
  /** One big count: at the top of Sell, and the reveals left. Cap it with `bigNumberMaxScale`. */
  bigNumber: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.56 },
  /** A property's own price, and the headline of a home. */
  display: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.56 },
  /** The headline that asks a guest to sign in. */
  headline: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.56 },
  /** The title in the bar at the top of a screen, beside Back. */
  pageTitle: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, letterSpacing: 0 },
  /** The title of an empty, error or done screen. */
  title: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 30, letterSpacing: -0.48 },
  /** The price on a full-width property card. */
  cardPrice: { fontFamily: fonts.bold, fontSize: 21, lineHeight: 26, letterSpacing: 0 },
  /** Section title on a page, sheet title. */
  titleSmall: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 25, letterSpacing: -0.19 },
  /** The title inside a white card, form group title. */
  heading: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 25, letterSpacing: -0.19 },
  /** Every other price. */
  price: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, letterSpacing: 0 },
  /** Row and card titles, field labels. */
  rowTitle: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, letterSpacing: 0 },
  button: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22 },
  /** A 48 high button, a pill, a link. */
  buttonSmall: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  /** What is typed in a field, and its hint. */
  input: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22, letterSpacing: 0 },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  label: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  bodySmall: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  labelSmall: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  /** The grey second line of a row, notes under a field, dates. */
  note: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
  noteStrong: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
  captionStrong: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
  tab: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
  tabSelected: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 16 },
} as const;

export const textStyles = scaleType(drawnType, scale, pixelRatio);

export const radius = {
  /** White card. */
  card: 18,
  /** The top corners of a bottom sheet, and the foot of a home's coloured top. */
  sheet: 28,
  /** The floating tab bar. */
  bar: 24,
  /** A section tab's top corners, a square choice tile. */
  tile: 18,
  /** Photo inside a card, field, choice row. */
  control: 14,
  checkbox: 7,
  /** Button, pill, search field, label on a photo, icon circle, switch. */
  pill: 999,
} as const;

/** Space between a page's content and the sides of the screen. */
export const pageEdge = 16 * scale;

/** The smallest thing a finger may be asked to hit. The design uses Android's 48 on both platforms. */
export const minTouch = 48;
