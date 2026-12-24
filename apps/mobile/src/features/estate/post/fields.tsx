import { useContext, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { CheckboxRow } from '@/features/ui/CheckboxRow';
import { Chip } from '@/features/ui/Chip';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextField, type TextFieldProps } from '@/features/ui/TextField';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { SubLegend } from './parts';
import { ShownProblems } from './problems';

/** What every step of the draft wizard is given. */
export interface FieldsProps {
  draft: OwnerListingDraft;
  errors: Partial<Record<keyof OwnerListingDraft, string>>;
  update: (patch: Partial<OwnerListingDraft>) => void;
}

interface ChoiceGroupProps<T extends string> {
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T | '';
  onChange: (value: T) => void;
  error?: string;
  isOptional?: boolean;
  /** Two or three short answers side by side in one track, in place of chips. Nothing need be chosen yet. */
  isSegmented?: boolean;
  /** The screen's own title asks the question; the legend is then only read out. */
  isLegendHidden?: boolean;
  /** A question inside a part that has its own heading: said smaller. */
  isSubLegend?: boolean;
}

/** A track's answers share it evenly while their words are short; longer ones take the room they need. */
const EVEN_WORDS = 9;

/** One question, its answers as radio buttons a screen reader reads as one group. */
export function ChoiceGroup<T extends string>({
  legend,
  options,
  value,
  onChange,
  error,
  isOptional = false,
  isSegmented = false,
  isLegendHidden = false,
  isSubLegend = false,
}: ChoiceGroupProps<T>) {
  const c = useColors();
  // Four or more never share evenly: on a narrow phone their words would wrap.
  const isEven = options.length === 2 || (options.length === 3 && options.every((option) => option.label.length <= EVEN_WORDS));
  return (
    <View style={styles.group}>
      {isLegendHidden ? null : <Legend title={legend} isSmall={isSubLegend} note={isOptional ? 'Optional' : undefined} />}
      <View
        style={isSegmented ? [styles.track, { backgroundColor: c.page, borderColor: c.controlLine }] : styles.wrap}
        accessibilityRole="radiogroup"
        accessibilityLabel={legend}
      >
        {options.map((option) =>
          isSegmented ? (
            <Segment key={option.value} label={option.label} isOn={option.value === value} isEven={isEven} onPress={() => onChange(option.value)} />
          ) : (
            <Chip key={option.value} role="radio" label={option.label} isSelected={option.value === value} onPress={() => onChange(option.value)} />
          ),
        )}
      </View>
      <FieldError message={error} />
    </View>
  );
}

function Legend({ title, note, isSmall }: { title: string; note?: string; isSmall: boolean }) {
  return isSmall ? <SubLegend>{title}</SubLegend> : <SectionTitle title={title} variant="heading" note={note} />;
}

interface CheckGroupProps<T extends string> {
  legend: string;
  options: readonly { value: T; label: string }[];
  values: readonly T[];
  onChange: (values: T[]) => void;
  /** Said under the chips, e.g. what leaving them all unticked means. */
  hint?: string;
  /** The same options in the order they are drawn. What is chosen is still given back in the order of `options`. */
  drawnOptions?: readonly { value: T; label: string }[];
  /** The screen's own title asks the question. */
  isLegendHidden?: boolean;
  /** Full-width rows with a box each, as the price's inclusions are drawn. */
  isRows?: boolean;
}

/** Choose several: the same chips as checkboxes, in the options' order. Always optional, as on the website. */
export function CheckGroup<T extends string>({
  legend,
  options,
  values,
  onChange,
  hint,
  drawnOptions = options,
  isLegendHidden = false,
  isRows = false,
}: CheckGroupProps<T>) {
  const toggle = (value: T) =>
    onChange(options.map((option) => option.value).filter((each) => (each === value ? !values.includes(each) : values.includes(each))));
  return (
    <View style={styles.group}>
      {isLegendHidden ? null : <SectionTitle title={legend} variant="heading" note="Optional" />}
      <View style={isRows ? undefined : styles.wrap}>
        {drawnOptions.map((option) => {
          // The legend is a separate text, so each box says which question it answers.
          const name = `${legend}: ${option.label}`;
          const isOn = values.includes(option.value);
          return isRows ? (
            <CheckboxRow key={option.value} label={option.label} accessibilityLabel={name} isChecked={isOn} onChange={() => toggle(option.value)} />
          ) : (
            <Chip key={option.value} role="checkbox" label={option.label} accessibilityLabel={name} isSelected={isOn} onPress={() => toggle(option.value)} />
          );
        })}
      </View>
      {hint ? <Note>{hint}</Note> : null}
    </View>
  );
}

/** `Segmented`'s look, as a radio button: an answer may still be missing, which that control cannot show. */
function Segment({ label, isOn, isEven, onPress }: { label: string; isOn: boolean; isEven: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected: isOn, checked: isOn }}
      style={({ pressed }) => [
        styles.segment,
        isEven && styles.even,
        isOn ? { backgroundColor: c.ink } : pressed && { backgroundColor: c.raised },
      ]}
    >
      <Text style={[textStyles.labelSmall, styles.centre, { color: isOn ? c.onInk : c.ink }]}>{label}</Text>
    </Pressable>
  );
}

/** One yes-or-no statement, as a checkbox with its words beside it. */
export function CheckBox({
  label,
  checked,
  onChange,
  accessibilityLabel,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** More than the visible words where several boxes read the same, e.g. "Room 2: AC". */
  accessibilityLabel?: string;
}) {
  return <CheckboxRow label={label} isChecked={checked} onChange={onChange} accessibilityLabel={accessibilityLabel} />;
}

/** A text field with its error under it, and "(optional)" in the label where the answer can be left out. */
export function Field({ error, isOptional = false, label, ...field }: TextFieldProps & { error?: string; isOptional?: boolean }) {
  return (
    <View style={styles.field}>
      <TextField label={isOptional ? `${label} (optional)` : label} {...field} hasError={Boolean(error)} />
      <FieldError message={error} />
    </View>
  );
}

/** A heading between groups of questions, as the website's subheads. */
export function Subhead({ children }: { children: string }) {
  return <SectionTitle title={children} variant="heading" />;
}

/**
 * A field's problem. Not live by default: Next announces the first error once, rather than every
 * error at the same time. `isLive` is for one that arrives on its own, as a pincode check's answer.
 */
export function FieldError({ message, isLive = false }: { message?: string; isLive?: boolean }) {
  const c = useColors();
  const problems = useContext(ShownProblems);
  if (!message) return null;
  return (
    <Text
      ref={(node) => {
        if (!node || !problems) return undefined;
        problems.add(node);
        return () => void problems.delete(node);
      }}
      style={[textStyles.note, { color: c.danger }]}
      accessibilityRole={isLive ? 'alert' : undefined}
      accessibilityLiveRegion={isLive ? 'polite' : undefined}
    >
      {message}
    </Text>
  );
}

export function Note({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Text style={[textStyles.note, { color: c.muted }]}>{children}</Text>;
}

/** The design's gaps between the parts of a step, which differ from part to part. */
export function Space({ size }: { size: 16 | 24 | 28 | 32 | 40 | 44 | 48 | 52 }) {
  return <View style={{ height: size }} />;
}

export const fieldStyles = StyleSheet.create({
  /** Two short fields side by side. */
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
});

const styles = StyleSheet.create({
  group: { gap: 12 },
  field: { gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  track: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, padding: 4, borderWidth: 1, borderRadius: radius.tile, borderCurve: 'continuous' },
  segment: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: minTouch,
    paddingHorizontal: 4,
    borderRadius: radius.segment,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  even: { flexBasis: 0 },
  centre: { textAlign: 'center' },
});
