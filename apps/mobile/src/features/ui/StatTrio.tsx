import { CountTiles } from '@/features/ui/CountTiles';
import type { SectionTone } from '@/features/ui/tone';

export interface StatTrioProps {
  /** Three spread across the row (Property), or two side by side (Business). */
  stats: readonly { value: string; label: string }[];
  tone?: SectionTone;
  /** Which one is picked out. Of three, the last (the area) unless said. */
  highlight?: number;
}

/** Large numbers with a word under each (SPEC 4.20). */
export function StatTrio({ stats, tone, highlight = stats.length === 3 ? 2 : undefined }: StatTrioProps) {
  return <CountTiles tiles={stats} tone={tone} highlight={highlight} size="large" />;
}
