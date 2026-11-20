/**
 * The approved design's tokens (apps/mobile/DESIGN.md, "Tokens"), as values a
 * phone can use. Screens use these names, never a hex of their own. If this
 * file and DESIGN.md disagree, DESIGN.md wins and this file is the bug.
 *
 * Kept free of React Native imports so the contrast test can load it under
 * plain Node. The platform comes from `process.env.EXPO_OS`, which Expo's
 * Babel preset inlines at build time.
 */
const isAndroid = process.env.EXPO_OS === 'android';

/** Light. Contrast ratios are checked in theme.test.ts, not trusted from here. */
const light = {
  /** Ground: the page. */
  page: '#FFFFFF',
  /** Cards, bars and sheets: they sit on the ground with a Line border, flat. */
  surface: '#FFFFFF',
  /** The design's warm-grey Surface: tiles, search fields, photo placeholders. */
  surfaceDim: '#F5F3F0',
  /** Line: borders, dividers, outlined chips. */
  border: '#E8E4DF',
  /** Text. */
  ink: '#0A2936',
  /** Long body copy. The design has one text colour, so this is ink. */
  body: '#0A2936',
  /** Secondary text. */
  muted: '#526575',
  placeholder: '#526575',
  /** Primary button and selected chip fill. Always with `onAction` text, never white. */
  action: '#FF5A00',
  actionPressed: '#E65000',
  onAction: '#001722',
  /** Links, "See all", selected icons: orange that reads as text on white and on Surface. */
  actionText: '#B83D00',
  /** The selected tint: 12% orange on white (iPhone tab, selected rows). */
  actionPale: '#FFEBE0',
  /** Android's selected-tab and chip indicator. */
  indicator: '#FFDCC8',
  /** The brand mark's orange (logo tile). Same value as `action`, different job. */
  orange: '#FF5A00',
  /** Outline for controls a person must find: text fields, unselected Android chips, switch off. */
  control: '#83949C',
  white: '#FFFFFF',
  /** The page colour over a photograph, so ink text keeps its contrast on it. */
  pageWash: 'rgba(255, 255, 255, 0.82)',
  /** Under white text on photos: #06121A at 74%, the design's darkest scrim stop. */
  scrim: 'rgba(6, 18, 26, 0.74)',
  error: '#BA1A1A',
  errorPale: '#FFDAD6',
  errorLine: '#F2B8B5',
  success: '#166534',
  successPale: '#DCFCE7',
  successLine: '#85C99A',
  warning: '#92400E',
  warningPale: '#FFF0E7',
  /** Seller badges, as the website draws them. */
  badgeOwnerLine: '#FFB38A',
  badgeAgentBg: '#EAF0F5',
  badgeAgentLine: '#B8C7D5',
  badgeAgentInk: '#334155',
  badgeBnbBg: '#DCFCE7',
  badgeBnbLine: '#85C99A',
  badgeBnbInk: '#166534',
};

export type Palette = { readonly [K in keyof typeof light]: string };

/** Dark: deep navy ground, orange unchanged. */
const dark: Palette = {
  page: '#0B1A24',
  surface: '#12242F',
  /** The design's dark Input colour: search fields and inputs. */
  surfaceDim: '#172C38',
  border: '#24394A',
  ink: '#F2F5F7',
  body: '#F2F5F7',
  muted: '#9FB3BF',
  placeholder: '#9FB3BF',
  action: '#FF5A00',
  actionPressed: '#E65000',
  onAction: '#001722',
  actionText: '#FF8A4C',
  actionPale: '#3A2116',
  indicator: '#4A2512',
  orange: '#FF5A00',
  control: '#61798A',
  white: '#FFFFFF',
  pageWash: 'rgba(11, 26, 36, 0.82)',
  scrim: 'rgba(6, 18, 26, 0.74)',
  error: '#FFB4AB',
  errorPale: '#410E0B',
  errorLine: '#8C1D18',
  success: '#86EFAC',
  successPale: '#0F3B24',
  successLine: '#1F6B3F',
  warning: '#FDBA74',
  warningPale: '#3A2116',
  badgeOwnerLine: '#7A3A1A',
  badgeAgentBg: '#1C3140',
  badgeAgentLine: '#36505F',
  badgeAgentInk: '#C9D6E0',
  badgeBnbBg: '#0F3B24',
  badgeBnbLine: '#1F6B3F',
  badgeBnbInk: '#86EFAC',
};

export const palettes = { light, dark } as const;

/**
 * The light palette, for screens built before the dark theme. They read this
 * at import time, so they cannot follow the system setting; new code reads
 * `useColors()` instead. The app stays light (app.json) until every screen
 * has moved over — see DESIGN.md, decision log 2026-11-19.
 */
export const colors = light;

/**
 * Manrope for headings and prices, Inter for everything else, as on the site.
 * A custom face on a phone carries its weight in its name, so a style names
 * the face rather than setting fontWeight.
 */
export const fonts = {
  heading: 'Manrope_800ExtraBold',
  headingBold: 'Manrope_700Bold',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

/**
 * Text styles, mapped to the system ones (DESIGN-AUDIT.md, "Dynamic Type").
 *
 * They scale: React Native multiplies fontSize and lineHeight by the phone's
 * text-size setting (Dynamic Type on iPhone, font scale on Android) unless a
 * Text opts out, and none may. Sizes follow DESIGN.md's per-platform scale.
 */
export const textStyles = {
  /** The Home hero headline over the photo (screen 1). */
  display: { fontFamily: fonts.heading, fontSize: 32, lineHeight: 35, letterSpacing: -0.6 },
  /** Large Title / headlineMedium: the screen title under a large-title bar. */
  largeTitle: { fontFamily: fonts.heading, fontSize: isAndroid ? 28 : 30, lineHeight: 36 },
  /** Title 2 / titleLarge. */
  title: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28 },
  /** Title 3 / titleMedium: section headings ("New in Dharwad"). */
  section: { fontFamily: fonts.headingBold, fontSize: isAndroid ? 20 : 18, lineHeight: 24 },
  /** Headline: emphasised body, button labels, list titles. */
  headline: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  /** Body / bodyLarge. */
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  /** Subheadline / bodyMedium: secondary lines. */
  subheadline: { fontFamily: fonts.regular, fontSize: isAndroid ? 14 : 15, lineHeight: 20 },
  /** Footnote / bodySmall. */
  footnote: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  /** Caption / labelMedium: pills, badges, small labels. */
  caption: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
} as const;

/** Corners per platform (DESIGN.md, "Type and shape"). */
export const radius = {
  /** Text fields and small controls. */
  control: isAndroid ? 8 : 12,
  /** Buttons: rounded on iPhone, full on Android. */
  button: isAndroid ? 999 : 12,
  card: isAndroid ? 12 : 16,
  sheet: isAndroid ? 28 : 26,
  chip: isAndroid ? 8 : 999,
  pill: 999,
} as const;

/** The smallest thing a finger may be asked to hit: 44 pt (HIG), 48 dp (Material). */
export const minTouch = isAndroid ? 48 : 44;
