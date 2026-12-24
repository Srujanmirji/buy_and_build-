import type { ColorValue } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '@/lib/theme';

/**
 * The website's line icons, the same paths drawn the same way (24-unit box,
 * 1.7 stroke, round ends), so a fact reads identically on both. Copied from
 * PropertyIcon.tsx and MarketplaceIcon.tsx; only the ones the app uses.
 *
 * Decorative: the label beside each icon says what it means, so screen
 * readers skip the drawing.
 */
const PATHS = {
  home: 'm3 10 9-7 9 7M5 9v12h5v-7h4v7h5V9',
  search: 'M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  pin: 'M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  user: 'M20 21a8 8 0 0 0-16 0M17 7a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
  building: 'M4 22V4h12v18M16 10h4v12M8 8h4M8 12h4M8 16h4M2 22h20',
  shield: 'M12 3 3 7v5c0 5 9 10 9 10s9-5 9-10V7l-9-4Zm-4 9 3 3 5-6',
  area: 'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
  bed: 'M3 18v3m18-3v3M3 18h18v-7H3v7ZM5 11V6h14v5M12 6v5',
  key: 'M14 10a6 6 0 1 0-4 4l3 3h3v3h4v-4l-6-6Z',
  phone: 'M7 3H3v4c0 8 6 14 14 14h4v-4l-5-2-2 2c-3-1-6-4-7-7l2-2-2-5Z',
  filter: 'M3 6h18M6 12h12M9 18h6',
  heart:
    'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  check: 'm5 12 4 4L19 6',
  box: 'm3 7 9-4 9 4v10l-9 4-9-4Zm0 0 9 4 9-4M12 11v10M7.5 5l9 4',
  briefcase: 'M3 7h18v13H3ZM8 7V4h8v3M3 13h18',
  /** The section tiles on Home (screen 1). */
  house: 'M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5M10 21v-6h4v6',
  blocks: 'M4 13h7v7H4ZM13 13h7v7h-7ZM8.5 4h7v7h-7Z',
  wrench: 'M14.7 6.3a4 4 0 0 0 5 5L11 20a2.1 2.1 0 0 1-3-3l8.7-8.7M5 5l4 4',
  chevronDown: 'm6 9 6 6 6-6',
  chevronLeft: 'm15 18-6-6 6-6',
  chevronRight: 'm9 18 6-6-6-6',
  close: 'M6 6l12 12M18 6 6 18',
  share: 'M12 3v13M7 8l5-5 5 5M5 13v7h14v-7',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
  offline: 'M4 4l16 16M8.5 15a5 5 0 0 1 6 0M5 11.5a10 10 0 0 1 4-2.3M14 9a10 10 0 0 1 5 2.5M12 19h.01',
  more: 'M6 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0M13 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0M20 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, color = colors.muted }: { name: IconName; size?: number; color?: ColorValue }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path d={PATHS[name]} />
    </Svg>
  );
}
