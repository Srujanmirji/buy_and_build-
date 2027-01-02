import type { ColorValue } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useColors } from '@/lib/useColors';

const HEART = 'M7 4h10v16l-5-4-5 4z';
const HOME = 'M3.500 11.500L12 4l8.500 7.500M6 10v10h12V10';

/**
 * Line icons in a 24-unit box with round ends. The first group is every drawing
 * on page 2's boards, its circles written as arcs so each icon stays one path.
 * The second is older icons the boards do not draw, still in use.
 *
 * Decorative: the label beside each icon says what it means, so screen
 * readers skip the drawing.
 */
const PATHS = {
  list: 'M9 7h11M9 12h11M9 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01',
  lorry:
    'M2.500 7h11v9h-11zM13.500 10.500h4l4 3V16h-8M5 17.5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M15 17.5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
  flag: 'M6 21V4h11l-2 4 2 4H6',
  help: 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0 -16 0M9.800 9.800a2.300 2.300 0 1 1 3.300 2c-.800.400-1.100.900-1.100 1.700M12 16.500h.01',
  info: 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0 -16 0M12 11v5M12 8h.01',
  calendar:
    'M6 5.5h12a2 2 0 0 1 2 2v10.5a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-10.5a2 2 0 0 1 2 -2zM4 10h16M8.500 3.500v4M15.500 3.500v4',
  gear: 'M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M12 3.500v3M12 17.500v3M3.500 12h3M17.500 12h3M6 6l2 2M16 16l2 2M18 6l-2 2M8 16l-2 2',
  ruler: 'M4 15L15 4l5 5L9 20zM8 11l2 2M11 8l2 2M14 5l2 2',
  signOut: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9',
  card: 'M5 6h14a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-8a2 2 0 0 1 2 -2zM3 10.500h18',
  cash: 'M5 7h14a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-6a2 2 0 0 1 2 -2zM9.7 12a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0 -4.6 0',
  back: 'M4 10h11a5 5 0 0 1 0 10h-4M8 6l-4 4 4 4',
  language: 'M4 6h9M8.500 4v2M6 6c1 4 3 6 6 7M11 6c-1 4-3 6-6 7M12 20l4-9 4 9M13.500 17h5',
  sort: 'M8 5v14M5 16l3 3 3-3M16 19V5M13 8l3-3 3 3',
  tune: 'M4 8h9M17 8h3M4 16h3M11 16h9M13 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M7 16a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
  receipt: 'M6 3.500h12v17l-3-2-3 2-3-2-3 2zM9 8.500h6M9 12.500h6',
  chevronRight: 'M9 5l7 7-7 7',
  heart: HEART,
  /** Saved: drawn filled. */
  heartFilled: HEART,
  search: 'M4.5 10.5a6 6 0 1 0 12 0a6 6 0 1 0 -12 0M15 15l5 5',
  chevronLeft: 'M15 5l-7 7 7 7',
  user: 'M8.5 8.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0M5 20a7 7 0 0 1 14 0',
  home: HOME,
  close: 'M6 6l12 12M18 6L6 18',
  mail: 'M3.500 6h17v12.500h-17zM4 7l8 6 8-6',
  tag: 'M12.500 4H20v7.500L11.500 20 4 12.500zM14.7 8a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0',
  chevronDown: 'M5 9l7 7 7-7',
  check: 'M5 12.500l4.500 4.500L19 7',
  plus: 'M12 5v14M5 12h14',
  phone:
    'M7 3.500l3 4-2 2.500c1 2.500 3 4.500 5.500 5.500l2.500-2 4 3c0 2.500-1.500 4-4 4C9.500 20 4 14 4 7.500c0-2.500 1-4 3-4z',
  pin: 'M12 21c-4-5-6.500-8-6.500-11.500a6.500 6.500 0 0 1 13 0C18.500 13 16 16 12 21zM10 9.5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
  bell: 'M7 16v-5a5 5 0 0 1 10 0v5l1.500 2h-13zM10.500 21h3',
  minus: 'M5 12h14',
  share: 'M12 14V4M8 7.500L12 4l4 3.500M6 12v8h12v-8',
  grid: 'M6 4h12a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-2a2 2 0 0 1 2 -2zM6 14h3a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-3a2 2 0 0 1 -2 -2v-2a2 2 0 0 1 2 -2zM17 14h1a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-1a2 2 0 0 1 -2 -2v-2a2 2 0 0 1 2 -2z',
  image:
    'M6 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2zM7.5 10a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0M5 18l5-5 3 3 3-3 4 4',
  lock: 'M7 11h10a2 2 0 0 1 2 2v5a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-5a2 2 0 0 1 2 -2zM8 11V8a4 4 0 0 1 8 0v3',
  document: 'M6 3.500h8l4 4v13H6zM14 3.500v4h4M9 12h6M9 16h6',
  camera: 'M4 8h4l1.500-2.500h5L16 8h4v11H4zM9 13a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
  floors: 'M4 4h16v16h-16v-16zM4 11h7M11 4v10M15 20v-6h5',
  filter:
    'M4 8h9M17 8h3M4 16h3M11 16h9M13 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M7 16a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
  star: 'M12 4l2.500 5.200 5.500.800-4 4 1 5.500-5-2.700-5 2.700 1-5.500-4-4 5.500-.800z',
  pencil: 'M5 19l1-4L16 5l3 3L9 18zM14 7l3 3',
  bed: 'M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M5.5 11a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0',
  external: 'M13 5h6v6M19 5l-9 9M10 6H5v13h13v-5',
  message: 'M4 5h16v11h-9l-4 4v-4H4z',
  meals: 'M7 4v16M4.500 4v4.500a2.500 2.500 0 0 0 5 0V4M17 20v-6M17 14c-2 0-3-2-3-5s1.200-5 3-5z',
  shop: 'M4 10l1.500-5h13L20 10M5 10v10h14V10M4 10h16M10 20v-5h4v5',
  clock: 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0 -16 0M12 7.500V12l3 2',
  idCard:
    'M3 6h18v12H3zM14 10h4M14 13.5h4M6 15.5c.3-1.7 1.3-2.5 2.7-2.5s2.4.8 2.7 2.5M7.1 10.3a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0',
  block: 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0 -16 0M6.500 6.500l11 11',
  eye: 'M2.500 12S6 6 12 6s9.500 6 9.500 6-3.500 6-9.500 6-9.500-6-9.500-6zM9.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0',
  refresh: 'M19 12a7 7 0 1 1-2-5M19 4v4h-4',
  warning: 'M12 4l9 16H3zM12 10v4M12 17h.01',
  washingMachine:
    'M5 3h14v18H5zM5 7.500h14M8 5.300h.1M11 5.300h.1M8 14a4 4 0 1 0 8 0a4 4 0 1 0 -8 0',
  bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
  bellOff: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4M4 4l16 16',
  hardware: 'M4 4h6v16H4zM14 4h6v16h-6zM10 7h4M10 12h4M10 17h4M7 8v.1M7 16v.1M17 8v.1M17 16v.1',
  waterproofing:
    'M12 3.500s5.500 6 5.500 10a5.500 5.500 0 0 1-11 0c0-4 5.500-10 5.500-10zM3.500 20.500c1.500-1 3-1 4.500 0s3 1 4.500 0 3-1 4.500 0 2.500.8 3.500 0',
  pause: 'M8 5v14M16 5v14',
  trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
  offline:
    'M3 3l18 18M8.500 15.500a5 5 0 0 1 7 0M5 12a10 10 0 0 1 4-2.500M19 12a10 10 0 0 0-5-3M12 19h.01',
  garden:
    'M12 21v-9M12 12c0-4 2.500-7 8-7 0 5-3 8-8 8M12 15c0-3-2.500-5.500-7-5.500 0 4 2.500 6 7 6',
  car: 'M4 16v-4l2-5h12l2 5v4zM4 12h16M6 17a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0M15 17a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0',
  cctv: 'M4 6l13-2 1.500 6-13 3zM18 7l2.500-.500M9 12v4H4M4 13v7',
  terrace:
    'M3 13h18M5 13v7M19 13v7M9.500 13v7M14.500 13v7M3 20h18M12 13V5M6 8c1-3 3-4 6-4s5 1 6 4z',
  solar: 'M6 11h12l3 8H3zM12 11v8M4.500 15h15M12 3v1.500M7 5l1 1.500M17 5l-1 1.500',
  borewell: 'M12 3s5 5.500 5 9a5 5 0 0 1-10 0c0-3.500 5-9 5-9zM4 20h16',
  bath: 'M3 12h18v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM6 12V6a2 2 0 0 1 4 0',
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
  wifi: 'M3 9.500a13 13 0 0 1 18 0M6 13a8.500 8.500 0 0 1 12 0M9 16.300a4 4 0 0 1 6 0M12 19.500h.01',
  broom: 'M19 4l-7 8M8 10.500l5.500 5C12 19 9 20.500 4 20.500c0-5 1-8 4-10zM8 20l2-3',
  cableTv: 'M3 7h18v12H3zM8 3l4 4 4-4M7 21.500h10',
  more: 'M4.1 12a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M10.6 12a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M17.1 12a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0',
  family:
    'M5 7a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M14.7 9a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0 -4.6 0M2.500 20v-2a5.500 5.500 0 0 1 11 0v2M15 14.300a4.500 4.500 0 0 1 6.500 4V20',
  briefcase: 'M4 8h16v12H4zM9 8V5h6v3M4 13h16',
  door: 'M3 20.500h18M6 20.500V3.500h12v17M14.500 12v.1',
  lift: 'M7 3.5h10a1 1 0 0 1 1 1v15a1 1 0 0 1 -1 1h-10a1 1 0 0 1 -1 -1v-15a1 1 0 0 1 1 -1zM12 3.500v17M8.500 11L9 9.500l.500 1.500M14.500 13l.500 1.500.500-1.500',
  stairs: 'M3 20h4.500v-4.500H12V11h4.500V6.500H21',
  video:
    'M5 6h8a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2v-8a2 2 0 0 1 2 -2zM15 10.500l6-3v9l-6-3',
  water: 'M12 4c4 5 6 7.500 6 10a6 6 0 0 1-12 0c0-2.500 2-5 6-10z',
  cleaning: 'M12 4v8M8 12h8l1.500 8h-11zM10.500 16v4M13.500 16v4',
  people:
    'M6 9a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M3.500 19c0-3.500 2.500-5.500 5.500-5.500s5.500 2 5.500 5.500M15 6.300a3 3 0 0 1 0 5.400M17 14c2 .7 3.500 2.400 3.500 5',
  paw: 'M5.5 11a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0M9 7a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0M13 7.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0M16 11.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0M12 12c-2.500 0-4.500 2.700-4.500 4.700 0 2.600 2.800 1.800 4.500 1.800s4.500.8 4.500-1.800c0-2-2-4.700-4.500-4.700z',
  leaf: 'M5 19C5 9 10 5 19 5c0 9-4 14-14 14zM5 19l7-7',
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
  shield: 'M12 3.500l7 3v5c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9v-5zM9 12l2.200 2.200L15 10.500',
  area: 'M4 9V4h5M20 15v5h-5M4 4l16 16',
  key: 'M4 15a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M11 12l8-8M16 7l3 3',
  box: 'M4 8l8-4 8 4v8.500l-8 4-8-4zM4 8l8 4 8-4M12 12v8.500',
  // Drawn as on the website's Services cards.
  crane: 'M5 21V3h2v18M7 5h13l-3 4M17 5v8M15 13h4v3h-4zM2 21h8',
  bricks: 'M3 6h18v12H3zM3 12h18M9 6v6M15 12v6',
  layers: 'M3 7l9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4',
  brush: 'M18 3L9 12l3 3 9-9zM9 12c-3 0-5 2-5 5 0 2-1 3-2 4 4 0 8-1 9-4z',
  bank: 'M3 21h18M5 21V10M9 21V10M15 21V10M19 21V10M2 10l10-7 10 7z',
  cart: 'M3 3h2l3 12h11l3-9H6M8 20a1 1 0 1 0 2 0a1 1 0 1 0 -2 0M17 20a1 1 0 1 0 2 0a1 1 0 1 0 -2 0',
  headset: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15h3v5H4zM17 15h3v5h-3z',
  blocks: 'M4 13h7v7H4ZM13 13h7v7h-7ZM8.5 4h7v7h-7Z',
  wrench:
    'M15.500 4.200l-2.900 2.900 .7 3.600 3.600 .7 2.900-2.900a5.400 5.400 0 0 1-7.200 5.700L7.200 19.600a2 2 0 0 1-2.800-2.800L9.800 11.400a5.400 5.400 0 0 1 5.700-7.200z',
  house: HOME,
  scale: 'M12 4v16M8 20h8M5 7h14M5 7l-2.500 6h5zM19 7l-2.500 6h5z',
  rupee: 'M7 5h10M7 9h10M8 5c7 0 7 8 0 8l6 7',
  truss: 'M4 20V8l8-4 8 4v12M4 12h16M4 20h16M4 12l8 8 8-8',
  book: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6',
} as const;

export type IconName = keyof typeof PATHS;

/** Solid shapes; every other icon is an outline. */
const FILLED: ReadonlySet<IconName> = new Set<IconName>(['heartFilled', 'more', 'play']);

export function Icon({
  name,
  size = 20,
  color: chosen,
}: {
  name: IconName;
  size?: number;
  /** Muted unless told otherwise. */
  color?: ColorValue;
}) {
  const { muted } = useColors();
  const color = chosen ?? muted;
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={FILLED.has(name) ? color : 'none'}
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path d={PATHS[name]} />
    </Svg>
  );
}
