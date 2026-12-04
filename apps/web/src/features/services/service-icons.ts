import type { MarketplaceIconName } from '../../shared/components/MarketplaceIcon';

const icons: readonly [RegExp, MarketplaceIconName][] = [
  [/mason|brick|demolition/i, 'brick'],
  [/tile|floor|ceiling|stone/i, 'layers'],
  [/paint|clean|dust|mop/i, 'brush'],
  [/plumb|water|drain/i, 'droplet'],
  [/carpent|furniture|wood|repair|welder/i, 'tool'],
  [/electric|wiring|solar|inverter/i, 'zap'],
  [/engineer|architect|surveyor|planning|interior|vastu/i, 'ruler'],
  [/legal|tax|accountant|auditor/i, 'file'],
  [/labour|helper|care/i, 'users'],
  [/concrete|crane|excavat|digging|bar bender/i, 'crane'],
  [/security|safety|pest/i, 'shield'],
  [/travel|truck|moving/i, 'truck'],
];

export function serviceIcon(label: string, fallback: MarketplaceIconName): MarketplaceIconName {
  return icons.find(([pattern]) => pattern.test(label))?.[1] ?? fallback;
}
