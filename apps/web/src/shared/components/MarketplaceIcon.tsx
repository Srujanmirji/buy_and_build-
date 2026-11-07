const PATHS = {
  home: 'm3 10 9-7 9 7v10H14v-6h-4v6H3Z',
  box: 'm3 7 9-4 9 4v10l-9 4-9-4Zm0 0 9 4 9-4M12 11v10M7.5 5l9 4',
  tool: 'M14 5a5 5 0 0 0-6 6L3 16a3 3 0 0 0 4 4l5-5a5 5 0 0 0 6-6l-3 3-3-3Z',
  search: 'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  pin: 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0ZM14 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  chevron: 'm6 9 6 6 6-6',
  check: 'm5 12 4 4L19 6',
  heart:
    'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'm6 6 12 12M6 18 18 6',
  phone: 'M7 3H5a2 2 0 0 0-2 2c0 9 7 16 16 16a2 2 0 0 0 2-2v-2l-5-2-2 2a14 14 0 0 1-7-7l2-2Z',
  cart: 'M3 3h2l3 12h11l3-9H6M9 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM18 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  star: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z',
  layers: 'm3 7 9-4 9 4-9 4Zm0 5 9 4 9-4M3 17l9 4 9-4',
  building: 'M4 22V4h12v18M16 10h4v12M8 8h4M8 12h4M8 16h4M2 22h20',
  bank: 'M3 21h18M5 21V10m4 11V10m6 11V10m4 11V10M2 10l10-7 10 7Z',
  crane: 'M5 21V3h2v18M7 5h13l-3 4M17 5v8M15 13h4v3h-4ZM2 21h8',
  brick: 'M3 6h18v12H3ZM3 12h18M9 6v6M15 12v6',
  lock: 'M6 11h12v10H6ZM8 11V7a4 4 0 1 1 8 0v4',
  key: 'M14 10a6 6 0 1 0-4 4l3 3h3v3h4v-4l-6-6Z',
  shield: 'M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6Z',
  'shield-check': 'M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6ZM9 12l2 2 4-4',
  crown: 'm3 8 4 4 5-7 5 7 4-4-2 11H5Z',
  briefcase: 'M3 7h18v13H3ZM8 7V4h8v3M3 13h18',
  file: 'M14 3H6v18h12V7Zm0 0v4h4M9 13h6M9 17h6',
  chart: 'M4 20V10m7 10V4m7 16v-8M2 22h20',
  grid: 'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
  user: 'M20 21a8 8 0 0 0-16 0M17 7a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
  users:
    'M16 21a6 6 0 0 0-12 0M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M22 21a6 6 0 0 0-4-5.7M16 4.1a4 4 0 0 1 0 7.8',
  edit: 'M4 20h4L19 9l-4-4L4 16ZM13 7l4 4',
  alert: 'M12 3 2 21h20ZM12 10v5M12 18h.01',
  ban: 'M5.6 5.6l12.8 12.8M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  headset: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15h3v5H4ZM17 15h3v5h-3Z',
  mail: 'M3 5h18v14H3Zm0 0 9 8 9-8',
  message: 'M4 4h16v12H8l-4 4Z',
  upload: 'M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4',
  logout: 'M9 4H4v16h5M16 8l4 4-4 4M20 12H9',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  zap: 'M13 2 4 14h7l-1 8 9-12h-7Z',
  droplet: 'M12 3s7 7 7 12a7 7 0 1 1-14 0c0-5 7-12 7-12Z',
  brush: 'M18 3 9 12l3 3 9-9ZM9 12c-3 0-5 2-5 5 0 2-1 3-2 4 4 0 8-1 9-4Z',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3Z',
  sun: 'M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  ruler: 'M3 17 17 3l4 4L7 21ZM7 13l2 2M10 10l2 2M13 7l2 2',
  tag: 'M3 3h8l10 10-8 8L3 11ZM7.5 7.5h.01',
  card: 'M2 5h20v14H2ZM2 10h20M6 15h4',
  rupee: 'M6 4h12M6 9h12M9 4c6 0 6 10 0 10H6l9 7',
  truck:
    'M1 5h13v11H1ZM14 9h4l4 4v3h-8M5.5 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM18.5 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  clock: 'M12 7v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  calendar: 'M3 5h18v16H3ZM3 10h18M8 3v4M16 3v4',
  sliders: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M14 4v4M8 10v4M16 16v4',
  locate: 'M12 2v4M12 18v4M2 12h4M18 12h4M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0',
  save: 'M5 3h11l3 3v15H5ZM8 3v5h7V3M8 21v-7h8v7',
  circle: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  pause: 'M9 5v14M15 5v14',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.7L20 8M20 3v5h-5',
  monitor: 'M3 4h18v12H3ZM8 20h8M12 16v4',
  mobile: 'M7 2h10v20H7ZM11 18h2',
  plus: 'M12 5v14M5 12h14',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  compass: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M16 8l-2 6-6 2 2-6Z',
  wifi: 'M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 20h.01',
} as const;

export type MarketplaceIconName = keyof typeof PATHS;

export function MarketplaceIcon({
  name,
  className,
}: {
  name: MarketplaceIconName;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
