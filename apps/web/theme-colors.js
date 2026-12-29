/*
 * Every colour of the site, and how each one becomes a CSS variable.
 *
 * A colour has one value per role: grounds (backgrounds and gradients), words
 * (text, placeholder, fill, stroke, caret, decoration, accent) and lines
 * (border, divide, ring, outline). The variable is named --<role>-<colour>,
 * for example --ground-slate-50. Leaves of one role with the same light and dark
 * value share the name of the first of them, so in CSS files write
 * theme('textColor.slate.900') rather than the variable name.
 */
import defaultColors from 'tailwindcss/colors.js';

export const colors = {
  // The four supplied brand colours are the anchors. Legacy palettes are
  // intentionally remapped here so every existing route inherits the new
  // visual system without one-off colour substitutions in feature code.
  white: '#F9F9F9',
  brand: {
    ink: '#092634',
    green: {
      DEFAULT: '#004E72',
      dark: '#092634',
    },
    mint: '#DCEAF0',
    amber: {
      DEFAULT: '#FF6E42',
      dark: '#D94C21',
    },
    terracotta: '#FF6E42',
    olive: '#004E72',
    gold: '#FF6E42',
    cream: '#F9F9F9',
    'cream-dim': '#DCE6EA',
  },
  slate: {
    50: '#F7F9FA',
    100: '#EDF2F4',
    200: '#DCE6EA',
    300: '#C5D4DB',
    400: '#8DA5B0',
    500: '#657E89',
    600: '#49626E',
    700: '#304B57',
    800: '#183A49',
    900: '#092F42',
    950: '#092634',
  },
  amber: {
    50: '#FFF3EF',
    100: '#FFE5DC',
    200: '#FFCBBB',
    300: '#FFAE94',
    400: '#FF8B67',
    500: '#FF6E42',
    600: '#E9582D',
    700: '#C6421B',
    800: '#973516',
    900: '#712C18',
    950: '#3F160A',
  },
  orange: {
    50: '#FFF3EF',
    100: '#FFE5DC',
    200: '#FFCBBB',
    300: '#FFAE94',
    400: '#FF8B67',
    500: '#FF6E42',
    600: '#E9582D',
    700: '#C6421B',
    800: '#973516',
    900: '#712C18',
    950: '#3F160A',
  },
  emerald: {
    50: '#EEF7FA',
    100: '#DCEEF4',
    200: '#B9DDE9',
    300: '#83C1D5',
    400: '#3E9BBC',
    500: '#11789F',
    600: '#006386',
    700: '#004E72',
    800: '#0A3C52',
    900: '#092F42',
    950: '#092634',
  },
  green: {
    50: '#EEF7FA',
    100: '#DCEEF4',
    200: '#B9DDE9',
    300: '#83C1D5',
    400: '#3E9BBC',
    500: '#11789F',
    600: '#006386',
    700: '#004E72',
    800: '#0A3C52',
    900: '#092F42',
    950: '#092634',
  },
  teal: {
    50: '#EEF7FA',
    100: '#DCEEF4',
    200: '#B9DDE9',
    300: '#83C1D5',
    400: '#3E9BBC',
    500: '#11789F',
    600: '#006386',
    700: '#004E72',
    800: '#0A3C52',
    900: '#092F42',
    950: '#092634',
  },
  yellow: {
    50: '#FFF3EF',
    100: '#FFE5DC',
    200: '#FFCBBB',
    300: '#FFAE94',
    400: '#FF8B67',
    500: '#FF6E42',
    600: '#E9582D',
    700: '#C6421B',
    800: '#973516',
    900: '#712C18',
    950: '#3F160A',
  },
  blue: {
    50: '#EEF7FA',
    100: '#DCEEF4',
    200: '#B9DDE9',
    300: '#83C1D5',
    400: '#3E9BBC',
    500: '#11789F',
    600: '#006386',
    700: '#004E72',
    800: '#0A3C52',
    900: '#092F42',
    950: '#092634',
  },
  sky: {
    50: '#EEF7FA',
    100: '#DCEEF4',
    200: '#B9DDE9',
    300: '#83C1D5',
    400: '#3E9BBC',
    500: '#11789F',
    600: '#006386',
    700: '#004E72',
    800: '#0A3C52',
    900: '#092F42',
    950: '#092634',
  },
  indigo: {
    50: '#EEF7FA',
    100: '#DCEEF4',
    200: '#B9DDE9',
    300: '#83C1D5',
    400: '#3E9BBC',
    500: '#11789F',
    600: '#006386',
    700: '#004E72',
    800: '#0A3C52',
    900: '#092F42',
    950: '#092634',
  },
  purple: {
    50: '#FFF3EF',
    100: '#FFE5DC',
    200: '#FFCBBB',
    300: '#FFAE94',
    400: '#FF8B67',
    500: '#FF6E42',
    600: '#E9582D',
    700: '#C6421B',
    800: '#973516',
    900: '#712C18',
    950: '#3F160A',
  },
  zinc: {
    100: '#EDF2F4',
    400: '#8DA5B0',
    900: '#092F42',
  },
  surface: {
    DEFAULT: '#F9F9F9',
    dim: '#DCE6EA',
    bright: '#FFFFFF',
    container: {
      lowest: '#FFFFFF',
      low: '#F3F7F8',
      DEFAULT: '#EAF1F3',
      high: '#E1EBEE',
      highest: '#D7E4E8',
    },
  },
  'on-surface': {
    DEFAULT: '#092634',
    variant: '#49626E',
  },
  'inverse-surface': {
    DEFAULT: '#092634',
    on: '#F9F9F9',
  },
  primary: {
    DEFAULT: '#004E72',
    container: '#FF6E42',
    fixed: '#FFE5DC',
    'fixed-dim': '#FFAE94',
  },
  'on-primary': {
    DEFAULT: '#FFFFFF',
    // Ink, not white: white on the brand orange is 2.78:1, ink is 5.65:1.
    container: '#092634',
  },
  secondary: {
    DEFAULT: '#092634',
    container: '#DCEEF4',
    fixed: '#EEF7FA',
    'fixed-dim': '#B9DDE9',
  },
  'on-secondary': {
    DEFAULT: '#FFFFFF',
    container: '#092634',
  },
  tertiary: {
    DEFAULT: '#FF6E42',
    container: '#FFE5DC',
    fixed: '#FFF3EF',
  },
  'on-tertiary': {
    DEFAULT: '#092634',
    container: '#712C18',
    fixed: '#712C18',
  },
  error: {
    DEFAULT: '#BA1A1A',
    container: '#FFDAD6',
  },
  'on-error': {
    DEFAULT: '#FFFFFF',
    container: '#93000A',
  },
  outline: {
    DEFAULT: '#657E89',
    variant: '#C5D4DB',
  },
};

/** Dark values per role. A colour that is not listed keeps its light value. */
const dark = { ground: {}, words: {}, lines: {} };

// Tailwind's own palettes that the site also uses, after ours so ours name the variables.
const { red, rose, violet } = defaultColors;
const source = { ...colors, red, rose, violet };

const channels = (hex) => {
  const full = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, '$&$&') : hex;
  return [1, 3, 5].map((at) => parseInt(full.slice(at, at + 2), 16)).join(' ');
};
const reference = (name) => `rgb(var(${name}) / <alpha-value>)`;

const light = {};
const darkened = {};
const names = new Map();

function define(name, lightHex, darkHex) {
  light[name] = channels(lightHex);
  if (darkHex) darkened[name] = channels(darkHex);
  return reference(name);
}

function walk(role, tree, over, path) {
  return Object.fromEntries(
    Object.entries(tree).map(([key, value]) => {
      const next = [...path, key];
      const darkValue = over?.[key];
      if (typeof value !== 'string') return [key, walk(role, value, darkValue, next)];
      const pair = `${role} ${value} ${darkValue}`.toLowerCase();
      if (!names.has(pair)) {
        names.set(pair, `--${role}-${next.filter((part) => part !== 'DEFAULT').join('-')}`);
      }
      return [key, define(names.get(pair), value, darkValue)];
    }),
  );
}

export const ground = walk('ground', source, dark.ground, []);
export const words = walk('word', source, dark.words, []);
export const lines = walk('line', source, dark.lines, []);

/** A border with no colour named (Tailwind's gray-200), and the gap inside a focus ring. */
export const defaultLine = define('--line-default', '#e5e7eb');
// Tailwind copies this one into its base styles as it is, so it takes no alpha placeholder.
define('--line-ring-offset', '#ffffff');
export const ringOffset = 'rgb(var(--line-ring-offset))';

export const variables = { ':root': light, 'html.dark': darkened };
