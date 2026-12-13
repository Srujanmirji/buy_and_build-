import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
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
}

/** One question, its answers as radio buttons a screen reader reads as one group. */
export function ChoiceGroup<T extends string>({ legend, options, value, onChange, error, isOptional = false }: ChoiceGroupProps<T>) {
  const c = useColors();
  return (
    <View style={styles.group}>
      <Legend text={legend} isOptional={isOptional} />
      <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={legend}>
        {options.map((option) => {
          const isOn = option.value === value;
          return (
            <Pressable
              key={option.value}
              onPress={() => onChange(option.value)}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ selected: isOn, checked: isOn }}
              style={({ pressed }) => [
                styles.option,
                { borderColor: isOn ? c.action : error ? c.error : c.border, backgroundColor: isOn ? c.action : c.surface },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[textStyles.subheadline, { color: isOn ? c.onAction : c.ink }]}>{option.label}</Text>
            </Pressable>
          );
        })}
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
}

/** Choose several: the same chips as checkboxes, in the options' order. Always optional, as on the website. */
export function CheckGroup<T extends string>({ legend, options, values, onChange, hint }: CheckGroupProps<T>) {
  const c = useColors();
  const toggle = (value: T) =>
    onChange(options.map((option) => option.value).filter((each) => (each === value ? !values.includes(each) : values.includes(each))));
  return (
    <View style={styles.group}>
      <Legend text={legend} isOptional />
      <View style={styles.wrap}>
        {options.map((option) => {
          const isOn = values.includes(option.value);
          return (
            <Pressable
              key={option.value}
              onPress={() => toggle(option.value)}
              accessibilityRole="checkbox"
              // The legend is a separate text, so each box says which question it answers.
              accessibilityLabel={`${legend}: ${option.label}`}
              accessibilityState={{ checked: isOn }}
              style={({ pressed }) => [
                styles.option,
                { borderColor: isOn ? c.action : c.border, backgroundColor: isOn ? c.action : c.surface },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[textStyles.subheadline, { color: isOn ? c.onAction : c.ink }]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {hint ? <Note>{hint}</Note> : null}
    </View>
  );
}

/** One yes-or-no statement, as a checkbox with its words beside it. */
export function CheckBox({
  label,
  checked,
  onChange,
  accessibilityLabel = label,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** More than the visible words where several boxes read the same, e.g. "Room 2: AC". */
  accessibilityLabel?: string;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => onChange(!checked)}
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked }}
      style={({ pressed }) => [styles.check, pressed && styles.pressed]}
    >
      <View style={[styles.box, { borderColor: checked ? c.action : c.border, backgroundColor: checked ? c.action : c.surface }]}>
        {checked ? <Text style={[textStyles.caption, { color: c.onAction }]}>✓</Text> : null}
      </View>
      <Text style={[textStyles.body, styles.grow, { color: c.ink }]}>{label}</Text>
    </Pressable>
  );
}

/** A text field with its error under it, and "(optional)" in the label where the answer can be left out. */
export function Field({ error, isOptional = false, label, ...field }: TextFieldProps & { error?: string; isOptional?: boolean }) {
  return (
    <View style={styles.field}>
      <TextField label={isOptional ? `${label} (optional)` : label} {...field} />
      <FieldError message={error} />
    </View>
  );
}

/** A heading between groups of questions, as the website's subheads. */
export function Subhead({ children }: { children: string }) {
  const c = useColors();
  return (
    <Text style={[textStyles.section, styles.subhead, { color: c.ink }]} accessibilityRole="header">
      {children}
    </Text>
  );
}

function Legend({ text, isOptional }: { text: string; isOptional: boolean }) {
  const c = useColors();
  return (
    <Text style={[textStyles.headline, { color: c.ink }]}>
      {text}
      {isOptional ? <Text style={[textStyles.footnote, { color: c.muted }]}> (optional)</Text> : null}
    </Text>
  );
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
      style={[textStyles.footnote, { color: c.error }]}
      accessibilityRole={isLive ? 'alert' : undefined}
      accessibilityLiveRegion={isLive ? 'polite' : undefined}
    >
      {message}
    </Text>
  );
}

export function Note({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Text style={[textStyles.footnote, { color: c.muted }]}>{children}</Text>;
}

export const fieldStyles = StyleSheet.create({
  /** Two short fields side by side. */
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
});

const styles = StyleSheet.create({
  group: { gap: 10 },
  field: { gap: 6 },
  subhead: { marginTop: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    minHeight: minTouch,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    borderWidth: 1,
    justifyContent: 'center',
  },
  check: { minHeight: minTouch, flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  pressed: { opacity: 0.75 },
});
