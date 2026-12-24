import { colors } from '../../lib/theme.ts';

/** Which section a shared part belongs to. `neutral` is for pages outside the three. */
export type SectionTone = 'properties' | 'materials' | 'services' | 'neutral';

const TONES: Record<SectionTone, { fill: string; pale: string }> = {
  properties: { fill: colors.properties, pale: colors.propertiesPale },
  materials: { fill: colors.materials, pale: colors.materialsPale },
  services: { fill: colors.services, pale: colors.servicesPale },
  neutral: { fill: colors.raised, pale: colors.surface },
};

/** `fill` is the section's strong colour, `pale` its tint. Words on either are `ink`, never grey on `fill`. */
export function toneColors(tone: SectionTone): { fill: string; pale: string } {
  return TONES[tone];
}
