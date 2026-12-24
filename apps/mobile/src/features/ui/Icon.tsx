import type { ColorValue } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '@/lib/theme';

const HEART = 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z';
const HOME = 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z';

/**
 * Line icons in a 24-unit box with round ends. The first group is the approved
 * design's own 24 (DESIGN.md, 2026-12-24), its circles written as arcs so each
 * icon stays one path. The second is older icons on screens not rebuilt yet.
 *
 * Decorative: the label beside each icon says what it means, so screen
 * readers skip the drawing.
 */
const PATHS = {
  home: HOME,
  search: 'M4.5 11a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0M16 16l4.5 4.5',
  tag: 'M4 4h8l8.5 8.5-8 8L4 12zM7.25 8.5a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0',
  heart: HEART,
  /** Saved: drawn filled. */
  heartFilled: HEART,
  user: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M4.5 20c1-4 4-5.5 7.5-5.5s6.5 1.5 7.5 5.5',
  grid: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z',
  star: 'M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7L12 17l-5.1 2.7 1-5.7-4.1-4 5.7-.8z',
  chevronLeft: 'M15 5l-7 7 7 7',
  chevronRight: 'M9 5l7 7-7 7',
  chevronDown: 'M6 9l6 6 6-6',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4',
  share: 'M12 15V4M8 7.5L12 3.5l4 4M5 12v8h14v-8',
  /** The design calls it sliders. */
  filter: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 7a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M6 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
  phone: 'M6 4h3.5l1.5 4.5-2 1.5a11 11 0 0 0 5 5l1.5-2 4.5 1.5V18a2 2 0 0 1-2 2A14 14 0 0 1 4 6a2 2 0 0 1 2-2z',
  camera: 'M4 8h4l1.5-2.5h5L16 8h4v11H4zM8.75 13a3.25 3.25 0 1 0 6.5 0a3.25 3.25 0 1 0 -6.5 0',
  /** The design calls it bin. */
  trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13',
  pencil: 'M5 19l1-4L16 5l3 3L9 18z',
  offline: 'M4 4l16 16M8.5 15a5 5 0 0 1 6 0M5 11.5a10 10 0 0 1 4-2.3M14 9a10 10 0 0 1 5 2.5M12 19h.01',

  pin: 'M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  building: 'M4 22V4h12v18M16 10h4v12M8 8h4M8 12h4M8 16h4M2 22h20',
  shield: 'M12 3 3 7v5c0 5 9 10 9 10s9-5 9-10V7l-9-4Zm-4 9 3 3 5-6',
  area: 'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
  bed: 'M3 18v3m18-3v3M3 18h18v-7H3v7ZM5 11V6h14v5M12 6v5',
  key: 'M14 10a6 6 0 1 0-4 4l3 3h3v3h4v-4l-6-6Z',
  box: 'm3 7 9-4 9 4v10l-9 4-9-4Zm0 0 9 4 9-4M12 11v10M7.5 5l9 4',
  briefcase: 'M3 7h18v13H3ZM8 7V4h8v3M3 13h18',
  blocks: 'M4 13h7v7H4ZM13 13h7v7h-7ZM8.5 4h7v7h-7Z',
  wrench: 'M14.7 6.3a4 4 0 0 0 5 5L11 20a2.1 2.1 0 0 1-3-3l8.7-8.7M5 5l4 4',
  house: HOME,
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, color = colors.muted }: { name: IconName; size?: number; color?: ColorValue }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={name === 'heartFilled' ? color : 'none'}
      stroke={color}
      // The three dots are points: only a heavy round end makes them visible.
      strokeWidth={name === 'more' ? 3 : 1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path d={PATHS[name]} />
    </Svg>
  );
}
