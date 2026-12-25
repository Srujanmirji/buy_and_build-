import type { ColorValue } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '@/lib/theme';

const HEART =
  'M12 20s-7.5-4.7-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.3 12 20 12 20z';
const HOME = 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z';

/**
 * Line icons in a 24-unit box with round ends. The first group is every drawing
 * on page 2's boards, its circles written as arcs so each icon stays one path.
 * The second is older icons the boards do not draw, still in use.
 *
 * Decorative: the label beside each icon says what it means, so screen
 * readers skip the drawing.
 */
const PATHS = {
  chevronRight: 'M9 6l6 6-6 6',
  heart: HEART,
  /** Saved: drawn filled. */
  heartFilled: HEART,
  search: 'M4.5 11a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0M16 16l4.5 4.5',
  chevronLeft: 'M15 5l-7 7 7 7',
  user: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M4.5 20c1-4 4-5.5 7.5-5.5s6.5 1.5 7.5 5.5',
  home: HOME,
  close: 'M6 6l12 12M18 6L6 18',
  mail: 'M3.500 6h17v12.500h-17zM4 7l8 6 8-6',
  tag: 'M4 4h8l8.5 8.5-8 8L4 12zM7.25 8.5a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0',
  chevronDown: 'M6 9l6 6 6-6',
  check: 'M5 12.5l4.500 4.500L19 7.500',
  plus: 'M12 5v14M5 12h14',
  phone:
    'M6 4h3.500l1.500 4-2 1.500a11 11 0 0 0 5.500 5.500l1.500-2 4 1.500V18a2 2 0 0 1-2 2A14 14 0 0 1 4 6a2 2 0 0 1 2-2z',
  pin: 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11zM9.5 10a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4',
  minus: 'M5 12h14',
  share: 'M12 15V4M8 7.500L12 4l4 3.500M6 12v8h12v-8',
  grid: 'M4 4h6.5v6.5H4zM13.500 4H20v6.500h-6.500zM4 13.500h6.500V20H4zM13.500 13.500H20V20h-6.500z',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 2.500-2.500L20 17M14.25 9a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0',
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  document: 'M6 3.500h12v17H6zM9 8h6M9 12h6M9 16h3',
  camera: 'M4 8h3.500L9 5.500h6L16.500 8H20v11H4zM8.5 13a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0',
  floors: 'M5 21V4h14v17M3 21h18M5 9.500h14M5 15h14M10 21v-3h4v3',
  filter:
    'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M7 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
  star: 'M12 4l2.400 5.200 5.600.6-4.200 3.800 1.200 5.600L12 16.300 7 19.200l1.200-5.600L4 9.800l5.600-.6z',
  pencil: 'M5 19l1-4L16 5l3 3L9 18z',
  bed: 'M4 19V6M4 16h16v3M20 16v-3a3 3 0 0 0-3-3h-6v6',
  external: 'M13 5h6v6M19 5l-9 9M10 6H5v13h13v-5',
  message: 'M4 5h16v11H10l-4 4v-4H4z',
  meals: 'M7 4v16M4.500 4v4.500a2.500 2.500 0 0 0 5 0V4M17 20v-6M17 14c-2 0-3-2-3-5s1.200-5 3-5z',
  shop: 'M4 10l1.500-5h13L20 10M5 10v10h14V10M4 10h16M10 20v-5h4v5',
  clock: 'M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0 -17 0M12 7v5l3.500 2',
  idCard:
    'M3 6h18v12H3zM14 10h4M14 13.5h4M6 15.5c.3-1.7 1.3-2.5 2.7-2.5s2.4.8 2.7 2.5M7.1 10.3a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0',
  block: 'M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0 -17 0M6 6l12 12',
  eye: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
  refresh: 'M19 12a7 7 0 1 1-2.200-5.100M19 4v4.500h-4.500',
  warning: 'M12 4l9 16H3zM12 10v4.500M12 17.300v.1',
  washingMachine:
    'M5 3h14v18H5zM5 7.500h14M8 5.300h.1M11 5.300h.1M8 14a4 4 0 1 0 8 0a4 4 0 1 0 -8 0',
  bolt: 'M13 3L5 13.500h6L10 21l8-10.500h-6z',
  bellOff: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4M4 4l16 16',
  hardware: 'M4 4h6v16H4zM14 4h6v16h-6zM10 7h4M10 12h4M10 17h4M7 8v.1M7 16v.1M17 8v.1M17 16v.1',
  waterproofing:
    'M12 3.500s5.500 6 5.500 10a5.500 5.500 0 0 1-11 0c0-4 5.500-10 5.500-10zM3.500 20.500c1.500-1 3-1 4.500 0s3 1 4.500 0 3-1 4.500 0 2.500.8 3.500 0',
  pause: 'M8 5v14M16 5v14',
  trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5',
  offline:
    'M4 4l16 16M5 12a10 10 0 0 1 4-2.500M19 12a10 10 0 0 0-5-2.800M8.500 15.500a5 5 0 0 1 5-1M12 19v.1',
  garden:
    'M12 21v-9M12 12c0-4 2.500-7 8-7 0 5-3 8-8 8M12 15c0-3-2.500-5.500-7-5.500 0 4 2.500 6 7 6',
  car: 'M4 12l2-5.500h12l2 5.500v6H4zM4 12h16M6 18v2M18 18v2M7.500 15h.1M16.500 15h.1',
  cctv: 'M4 6l13-2 1.500 6-13 3zM18 7l2.500-.500M9 12v4H4M4 13v7',
  terrace:
    'M3 13h18M5 13v7M19 13v7M9.500 13v7M14.500 13v7M3 20h18M12 13V5M6 8c1-3 3-4 6-4s5 1 6 4z',
  solar: 'M6 11h12l3 8H3zM12 11v8M4.500 15h15M12 3v1.500M7 5l1 1.500M17 5l-1 1.500',
  borewell: 'M12 3s5 5.500 5 9a5 5 0 0 1-10 0c0-3.500 5-9 5-9zM4 20h16',
  bath: 'M3 12h18v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM6 12V6a2 2 0 0 1 4 0M7 19l-1 2M17 19l1 2',
  snowflake:
    'M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500L12 7l2.500-2.500M9.500 19.500L12 17l2.500 2.500',
  balcony: 'M3 12h18M3 20h18M4.500 12v8M8.250 12v8M12 12v8M15.750 12v8M19.500 12v8M7 12V4h10v8',
  bulb: 'M9 18h6M10 21h4M9 15c-2-1.500-3-3.200-3-5.500a6 6 0 0 1 12 0c0 2.300-1 4-3 5.500z',
  wardrobe: 'M5 3h14v16H5zM12 3v16M10 10v2M14 10v2M7 19v2M17 19v2',
  fan: 'M10.5 12a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0M12 10.500C11 4 15 3 16 6c.5 2-2 3-4 4.500zM13.500 12c6.500-1 7.500 3 4.500 4-2 .5-3-2-4.500-4zM12 13.500c1 6.500-3 7.500-4 4.500-.5-2 2-3 4-4.500zM10.500 12C4 13 3 9 6 8c2-.5 3 2 4.500 4z',
  airConditioner: 'M3 5h18v7H3zM6 9h8M7 15v3M12 15v5M17 15v3',
  tv: 'M3 5h18v12H3zM8 20h8M12 17v3',
  fridge: 'M6 3h12v18H6zM6 10h12M9 6v1.500M9 13v3',
  geyser:
    'M7 3h10v12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2zM10 17v4M14 17v4M10 7h4M10.5 12a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0',
  sofa: 'M5 11V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4M3 11h3v4h12v-4h3v7H3zM6 18v2M18 18v2',
  diningTable: 'M3 9h18M6 9v10M18 9v10M9.500 9l1-4h3l1 4',
  kitchen: 'M3 4h18v6H3zM3 13h18v7H3zM12 4v6M12 13v7M9 7v.1M15 7v.1',
  chimney: 'M9 3h6v7l5 6H4l5-6zM7 19v2M12 19v2M17 19v2',
  microwave: 'M3 6h18v12H3zM6 9h8v6H6zM17.500 9v.1M17.500 12v.1M17.500 15v.1',
  exhaustFan: 'M4 4h16v16H4zM7 12a5 5 0 1 0 10 0a5 5 0 1 0 -10 0M12 7v10M7 12h10',
  curtains: 'M3 4h18M5 4v16h3c0-5 3-9 3-16M19 4v16h-3c0-5-3-9-3-16',
  stove: 'M4 11h16v8H4zM8 15v.1M16 15v.1M6 8h4M14 8h4',
  wifi: 'M3 9.500a13 13 0 0 1 18 0M6 13a8.500 8.500 0 0 1 12 0M9 16.300a4.300 4.300 0 0 1 6 0M12 19.500v.1',
  broom: 'M19 4l-7 8M8 10.500l5.500 5C12 19 9 20.500 4 20.500c0-5 1-8 4-10zM8 20l2-3',
  cableTv: 'M3 7h18v12H3zM8 3l4 4 4-4M7 21.500h10',
  more: 'M4.1 12a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M10.6 12a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M17.1 12a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0',
  family:
    'M5 7a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M14.7 9a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0 -4.6 0M2.500 20v-2a5.500 5.500 0 0 1 11 0v2M15 14.300a4.500 4.500 0 0 1 6.500 4V20',
  briefcase: 'M4 8h16v12H4zM9 8V5h6v3M4 13h16',
  door: 'M3 20.500h18M6 20.500V3.500h12v17M14.500 12v.1',
  lift: 'M4.500 3.500h15v17h-15zM12 3.500v17M7 10.500l1.300-2 1.300 2M14.400 13.500l1.300 2 1.300-2',
  stairs: 'M3 20h4.500v-4.500H12V11h4.500V6.500H21',
  video: 'M3 6h12v12H3zM15 10.500l6-3v9l-6-3z',
  water: 'M12 4c3.500 4.300 5.500 7 5.500 9.800a5.500 5.500 0 0 1-11 0C6.500 11 8.500 8.300 12 4z',
  cleaning: 'M12 4v8M8 12h8l1.500 8h-11zM10.500 16v4M13.500 16v4',
  people:
    'M6 9a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M3.500 19c0-3.500 2.500-5.500 5.500-5.500s5.500 2 5.500 5.500M15 6.300a3 3 0 0 1 0 5.400M17 14c2 .7 3.500 2.400 3.500 5',
  paw: 'M5.5 11a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0M9 7a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0M13 7.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0M16 11.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0M12 12c-2.500 0-4.500 2.700-4.500 4.700 0 2.600 2.800 1.800 4.500 1.800s4.500.8 4.500-1.800c0-2-2-4.700-4.500-4.700z',
  leaf: 'M5 19C5 10 10 5 19 5c0 9-4.500 13-10 13-1.500 0-2.500-.5-3-1M5 19c2-4 5-7 9-9',
  phoneOff:
    'M6 4h3.500l1.500 4-2 1.500a11 11 0 0 0 5.500 5.500l1.500-2 4 1.500V18a2 2 0 0 1-2 2A14 14 0 0 1 4 6a2 2 0 0 1 2-2zM20 4l-6 6M14 4l6 6',
  warehouse: 'M3.500 20V9L12 4.500 20.500 9v11M7 20v-8h10v8M7 15h10',
  searchOff: 'M4.5 11a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0M16 16l4.500 4.500M9 9l4 4M13 9l-4 4',
  download: 'M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 19.500h14',
  calculator: 'M6 3.500h12v17H6zM9 7.500h6M9 12h.1M12 12h.1M15 12h.1M9 16h.1M12 16h.1M15 16h.1',
  compare: 'M4 5h6v14H4zM14 5h6v14h-6z',
  /** Drawn filled. */
  play: 'M8 5.500l11 6.500-11 6.500z',

  arrow: 'M4 12h16m-6-6 6 6-6 6',
  building: 'M4 22V4h12v18M16 10h4v12M8 8h4M8 12h4M8 16h4M2 22h20',
  shield: 'M12 3 3 7v5c0 5 9 10 9 10s9-5 9-10V7l-9-4Zm-4 9 3 3 5-6',
  area: 'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
  key: 'M14 10a6 6 0 1 0-4 4l3 3h3v3h4v-4l-6-6Z',
  box: 'm3 7 9-4 9 4v10l-9 4-9-4Zm0 0 9 4 9-4M12 11v10M7.5 5l9 4',
  blocks: 'M4 13h7v7H4ZM13 13h7v7h-7ZM8.5 4h7v7h-7Z',
  wrench: 'M14.7 6.3a4 4 0 0 0 5 5L11 20a2.1 2.1 0 0 1-3-3l8.7-8.7M5 5l4 4',
  house: HOME,
  scale: 'M12 4v16M8 20h8M5 7h14M5 7l-2.500 6h5zM19 7l-2.500 6h5z',
  rupee: 'M7 5h10M7 9h10M8 5c7 0 7 8 0 8h-1l8 7',
  truss: 'M4 20V8l8-4 8 4v12M4 12h16M4 20h16M4 12l8 8 8-8',
  book: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6',
} as const;

export type IconName = keyof typeof PATHS;

/** Solid shapes; every other icon is an outline. */
const FILLED: ReadonlySet<IconName> = new Set<IconName>(['heartFilled', 'more', 'play']);

export function Icon({
  name,
  size = 20,
  color = colors.muted,
}: {
  name: IconName;
  size?: number;
  color?: ColorValue;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={FILLED.has(name) ? color : 'none'}
      stroke={color}
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path d={PATHS[name]} />
    </Svg>
  );
}
