import { useContext, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { CheckboxRow } from '@/features/ui/CheckboxRow';
import { InsideSheet } from '@/features/ui/insideSheet';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextField, type TextFieldProps } from '@/features/ui/TextField';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';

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
}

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
}: ChoiceGroupProps<T>) {
  const c = useColors();
  const Answer = isSegmented ? Segment : ChoiceChip;
  return (
    <View style={styles.group}>
      {isLegendHidden ? null : <SectionTitle title={legend} variant="heading" note={isOptional ? 'Optional' : undefined} />}
      <View
        style={isSegmented ? [styles.track, { backgroundColor: c.surface }] : styles.wrap}
        accessibilityRole="radiogroup"
        accessibilityLabel={legend}
      >
        {options.map((option) => (
          <Answer key={option.value} role="radio" label={option.label} isOn={option.value === value} onPress={() => onChange(option.value)} />
        ))}
      </View>
      <FieldError message={error} />
    </View>
  );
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
}: CheckGroupProps<T>) {
  const toggle = (value: T) =>
    onChange(options.map((option) => option.value).filter((each) => (each === value ? !values.includes(each) : values.includes(each))));
  return (
    <View style={styles.group}>
      {isLegendHidden ? null : <SectionTitle title={legend} variant="heading" note="Optional" />}
      <View style={styles.wrap}>
        {drawnOptions.map((option) => (
          <ChoiceChip
            key={option.value}
            role="checkbox"
            label={option.label}
            // The legend is a separate text, so each box says which question it answers.
            accessibilityLabel={`${legend}: ${option.label}`}
            isOn={values.includes(option.value)}
            onPress={() => toggle(option.value)}
          />
        ))}
      </View>
      {hint ? <Note>{hint}</Note> : null}
    </View>
  );
}

interface AnswerProps {
  role: 'radio' | 'checkbox';
  label: string;
  isOn: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
}

/** The shared `Chip`'s look, as a radio button or a checkbox: that one is always a button. */
function ChoiceChip({ role, label, isOn, onPress, accessibilityLabel = label }: AnswerProps) {
  const c = useColors();
  const isInSheet = useContext(InsideSheet);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={role === 'radio' ? { selected: isOn, checked: isOn } : { checked: isOn }}
      style={({ pressed }) => [
        styles.chip,
        isInSheet && styles.chipInSheet,
        { backgroundColor: isOn ? c.ink : isInSheet ? c.raised : c.surface },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[isOn ? textStyles.labelStrong : textStyles.label, { color: isOn ? c.onInk : c.ink }]}>{label}</Text>
    </Pressable>
  );
}

/** `Segmented`'s look, as a radio button: an answer may still be missing, which that control cannot show. */
function Segment({ role, label, isOn, onPress }: AnswerProps) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ selected: isOn, checked: isOn }}
      style={({ pressed }) => [styles.segment, isOn && { backgroundColor: c.raised }, pressed && styles.pressed]}
    >
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        maxFontSizeMultiplier={1.6}
        style={[isOn ? textStyles.labelStrong : textStyles.label, { color: c.ink }]}
      >
        {label}
      </Text>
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
  if (!message) return null;
  return (
    <Text
      style={[textStyles.caption, { color: c.danger }]}
      accessibilityRole={isLive ? 'alert' : undefined}
      accessibilityLiveRegion={isLive ? 'polite' : undefined}
    >
      {message}
    </Text>
  );
}

export function Note({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Text style={[textStyles.caption, { color: c.muted }]}>{children}</Text>;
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
  group: { gap: 14 },
  field: { gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: minTouch,
    minWidth: minTouch,
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipInSheet: { paddingHorizontal: 12 },
  track: { flexDirection: 'row', padding: 4, borderRadius: radius.pill },
  segment: {
    flex: 1,
    minHeight: minTouch,
    paddingHorizontal: 4,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
});
