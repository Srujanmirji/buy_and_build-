import { ChoiceRow } from '@/features/ui/ChoiceRow';

export interface CheckboxRowProps {
  label: string;
  /** A second line in small grey print: "Out of stock now". */
  detail?: string;
  isChecked: boolean;
  onChange: (isChecked: boolean) => void;
  isDisabled?: boolean;
  /** No outline of its own: a row inside a white card. */
  isPlain?: boolean;
  /** More than the visible words where several rows read the same: "Room 2: AC". */
  accessibilityLabel?: string;
}

/** One answer of a pick-many list, or one statement to agree to. The whole row is the target. */
export function CheckboxRow({ isChecked, onChange, ...row }: CheckboxRowProps) {
  return (
    <ChoiceRow kind="checkbox" isOn={isChecked} onPress={() => onChange(!isChecked)} {...row} />
  );
}
