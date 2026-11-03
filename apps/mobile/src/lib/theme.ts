/**
 * The website's design, as values a phone can use.
 *
 * Every colour, face and radius here comes from the website — the property
 * marketplace's own tokens (apps/web/src/features/properties/properties.css)
 * and the site theme (apps/web/tailwind.config.js) — so the app and the site
 * read as one product. Screens use these names, never a hex of their own.
 */
export const colors = {
  /** Text and anything that must read as "the thing itself". */
  ink: '#0A2936',
  /** Secondary text. 5.3:1 on white. */
  muted: '#5B7180',
  /** Long body copy: a step lighter than ink, still 9:1 on white. */
  body: '#304B57',
  /** The site's main action colour: buttons, links, the selected tab. 5.9:1 with white. */
  action: '#BD4000',
  actionPressed: '#A33700',
  actionPale: '#FFF0E7',
  actionLine: '#E7B9A3',
  /** The brand orange, for marks and accents only: too light for white text. */
  orange: '#FF5A00',
  /** Petrol blue: the site's primary, used for selected filters and links on dark. */
  primary: '#004E72',
  primaryPale: '#DCEEF4',
  page: '#F8FAF7',
  /** The page colour over a photograph, so ink text keeps full contrast on it. */
  pageWash: 'rgba(248, 250, 247, 0.82)',
  surface: '#FFFFFF',
  /** Photo placeholders and quiet fills. */
  surfaceDim: '#EAF1F3',
  border: '#E8E8E6',
  /** Inputs, outline buttons, chips: a border that reads as a control. 3:1+ on white. */
  control: '#71838E',
  placeholder: '#8DA5B0',
  white: '#FFFFFF',
  /** Over photos: the site's overlay. */
  scrim: 'rgba(5, 23, 34, 0.78)',
  error: '#BA1A1A',
  errorPale: '#FFDAD6',
  errorLine: '#F2B8B5',
  success: '#166534',
  successPale: '#E5F5E9',
  successLine: '#85C99A',
  warning: '#92400E',
  warningPale: '#FFF0E7',
  /** Seller badges, as the website draws them. */
  badgeOwnerLine: '#FFB38A',
  badgeAgentBg: '#EAF0F5',
  badgeAgentLine: '#B8C7D5',
  badgeAgentInk: '#334155',
  badgeBnbBg: '#E5F5E9',
  badgeBnbLine: '#85C99A',
  badgeBnbInk: '#166534',
} as const;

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

/** The site's type scale. */
export const textSize = {
  xs: 12,
  sm: 14,
  base: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  /** Buttons and inputs. */
  control: 6,
  /** Cards and list rows. */
  card: 12,
  /** Sheets and large panels. */
  panel: 16,
  pill: 999,
} as const;
