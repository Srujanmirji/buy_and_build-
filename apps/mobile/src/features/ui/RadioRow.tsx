import { ChoiceRow } from '@/features/ui/ChoiceRow';

export interface RadioRowProps {
  label: string;
  /** A second line in small grey print. */
  detail?: string;
  isSelected: boolean;
  onSelect: () => void;
  isDisabled?: boolean;
  accessibilityLabel?: string;
}

/**
 * One answer of a pick-one list (Sort, Report). The whole row is the target.
 * Wrap the list in a View with `accessibilityRole="radiogroup"` and the question
 * as its label.
 */
export function RadioRow({ isSelected, onSelect, ...row }: RadioRowProps) {
  return <ChoiceRow kind="radio" isOn={isSelected} onPress={onSelect} {...row} />;
}
