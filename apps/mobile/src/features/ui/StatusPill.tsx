import { Badge, type BadgeProps } from '@/features/ui/Badge';

export type StatusTone = 'neutral' | 'progress' | 'success' | 'warning' | 'error';

export interface StatusPillProps {
  /** Always a word ("Live", "Out for delivery"): the colour never says it alone. */
  label: string;
  tone: StatusTone;
}

/** "Live" on the owner's own listings is the pale badge; the navy one is for `Badge` on a business. */
const BADGE_TONES: Record<StatusTone, BadgeProps['tone']> = {
  neutral: 'neutral',
  progress: 'properties',
  success: 'properties',
  warning: 'materials',
  error: 'danger',
};

/** An order, listing or lead status, drawn as a `Badge`. */
export function StatusPill({ label, tone }: StatusPillProps) {
  return <Badge label={label} tone={BADGE_TONES[tone]} />;
}
