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
const night = {
  ground: '#0B1B26',
  recess: '#10232F',
  card: '#152B39',
  line: '#274250',
  control: '#6F8A99',
  ink: '#EAF1F5',
  muted: '#A7B8C2',
  lift: '#2C4C60',
};

const families = (shades, ...names) => Object.fromEntries(names.map((name) => [name, shades]));
const blue = ['emerald', 'green', 'teal', 'blue', 'sky', 'indigo'];
const orange = ['amber', 'orange', 'yellow', 'purple'];
const rosy = ['rose', 'red'];

// prettier-ignore
const darkGround = {
  white: night.card,
  slate: { 50: night.recess, 100: '#1E3746', 200: night.line, 300: '#3A5665', 400: '#5B7686', 500: '#4A6B7E', 600: '#406074', 700: '#375970', 800: '#315268', 900: night.lift, 950: night.lift },
  zinc: { 100: '#1E3746', 900: night.lift },
  ...families({ 50: '#17364B', 100: '#1B435E', 200: '#245674', 300: '#2F6D8E', 400: '#3E9BBC', 500: '#11789F', 600: '#0F6F98', 700: '#0F6591', 800: '#0C5276', 900: night.lift, 950: night.lift }, ...blue),
  ...families({ 50: '#37271F', 100: '#482F24', 200: '#5F3A29', 300: '#8A4A2C' }, ...orange),
  ...families({ 50: '#40252A', 100: '#4A262A', 200: '#6A3540' }, ...rosy),
  violet: { 100: '#38305A' },
  surface: { DEFAULT: night.ground, dim: '#1E3746', bright: night.card, container: { lowest: night.card, low: night.recess, DEFAULT: '#1A3241', high: '#1E3746', highest: night.line } },
  'on-surface': { DEFAULT: night.lift, variant: '#406074' },
  'inverse-surface': { DEFAULT: night.lift },
  primary: { DEFAULT: '#0F6591', fixed: '#482F24' },
  secondary: { DEFAULT: night.lift, container: '#1B435E', fixed: '#17364B', 'fixed-dim': '#245674' },
  tertiary: { container: '#482F24', fixed: '#37271F' },
  error: { container: '#4A262A' },
  brand: { ink: night.lift, mint: '#1B435E', cream: night.ground, 'cream-dim': '#1E3746', green: { DEFAULT: '#0F6591', dark: night.lift }, olive: '#0F6591' },
};

// prettier-ignore
const darkWords = {
  slate: { 400: '#8CA2AE', 500: '#9FB1BB', 600: night.muted, 700: '#C6D3DA', 800: '#DCE5EA', 900: '#E6EDF1', 950: night.ink },
  zinc: { 400: '#8CA2AE', 900: night.ink },
  ...families({ 400: '#7CC3E3', 500: '#7CC3E3', 600: '#7CC3E3', 700: '#7CC3E3', 800: '#A3D6EC', 900: '#BFE3F2', 950: night.ink }, ...blue),
  ...families({ 400: '#FF9A73', 500: '#FF9A73', 600: '#FF9A73', 700: '#FF9A73', 800: '#FFB394', 900: '#FFC9B3', 950: '#FFE5DC' }, ...orange),
  ...families({ 500: '#FF9D94', 600: '#FF9D94', 700: '#FF9D94', 800: '#FFB8B2', 900: '#FFD0CC', 950: '#FFE3E0' }, ...rosy),
  violet: { 800: '#C9BDF5', 900: '#DDD4FA' },
  'on-surface': { DEFAULT: night.ink, variant: night.muted },
  primary: { DEFAULT: '#7CC3E3', container: '#FF9A73' },
  secondary: { DEFAULT: night.ink },
  tertiary: { DEFAULT: '#FF9A73' },
  'on-tertiary': { container: '#FFC9B3', fixed: '#FFC9B3' },
  'on-secondary': { container: night.ink },
  error: { DEFAULT: '#FF9D94' },
  'on-error': { container: '#FFC9C4' },
  outline: { DEFAULT: '#8CA2AE' },
  brand: { ink: night.ink, green: { DEFAULT: '#7CC3E3', dark: night.ink }, olive: '#7CC3E3', terracotta: '#FF9A73', amber: { DEFAULT: '#FF9A73', dark: '#FF9A73' } },
};

// prettier-ignore
const darkLines = {
  white: night.card,
  slate: { 50: '#1E3746', 100: '#1E3746', 200: night.line, 300: '#3A5665', 400: night.control, 500: night.control, 600: night.control, 700: night.control, 800: night.control, 900: night.control, 950: night.control },
  ...families({ 50: '#1B435E', 100: '#204E6C', 200: '#2B5D7C', 300: '#3B7699', 400: '#5AA6CB', 500: '#7CC3E3', 600: '#7CC3E3', 700: '#7CC3E3', 800: '#7CC3E3', 900: night.control, 950: night.control }, ...blue),
  ...families({ 50: '#482F24', 100: '#573628', 200: '#6B4231', 300: '#8A533C' }, ...orange),
  ...families({ 100: '#4F2A32', 200: '#6A3540', 300: '#8F4A54', 400: '#C4656A' }, ...rosy),
  'on-surface': { DEFAULT: night.control, variant: night.control },
  primary: { DEFAULT: '#7CC3E3' },
  secondary: { DEFAULT: night.control, container: '#245674' },
  outline: { DEFAULT: night.control, variant: '#3A5665' },
  error: { DEFAULT: '#FF9D94', container: '#6A3540' },
  brand: { ink: night.control },
};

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

export const ground = walk('ground', source, darkGround, []);
export const words = walk('word', source, darkWords, []);
export const lines = walk('line', source, darkLines, []);

/** A border with no colour named (Tailwind's gray-200), and the gap inside a focus ring. */
export const defaultLine = define('--line-default', '#e5e7eb', night.line);
// Tailwind copies this one into its base styles as it is, so it takes no alpha placeholder.
define('--line-ring-offset', '#ffffff', night.ground);
export const ringOffset = 'rgb(var(--line-ring-offset))';

// Orange grounds stay orange in the dark, so the ink on them stays dark too.
const orangeGrounds = ['amber-400', 'amber-500', 'orange-500', 'brand-gold', 'primary-container'];
const inkOnOrange = [
  ['brand', 'ink'],
  ['on-surface', 'DEFAULT'],
  ['slate', '700'],
  ['slate', '800'],
  ['slate', '900'],
  ['slate', '950'],
];
const darkInk = Object.fromEntries(
  inkOnOrange.map(([family, shade]) => {
    const name = words[family][shade].match(/--[\w-]+/)[0];
    return [name, light[name]];
  }),
);

// Attribute selectors: Tailwind drops or copies plugin rules that are written with class names.
const root = 'html[class~="dark"]';
const onOrange = orangeGrounds.map((name) => `[class~="bg-${name}"]`).join(', ');

export const variables = {
  // Named on ::backdrop too: older browsers do not inherit them there, and a
  // dialog's scrim keeps its light-theme colour in the dark.
  ':root, ::backdrop': light,
  [root]: darkened,
  [`${root} :is(${onOrange})`]: darkInk,
  // A field's edge is all that shows where to type, so it stands out more than a card's.
  [`${root} :is(input, select, textarea)`]: Object.fromEntries(
    ['--line-default', '--line-slate-200', '--line-slate-300'].map((name) => [
      name,
      darkened['--line-slate-400'],
    ]),
  ),
};
