import { useContext, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { moneyText } from '@buybuild/utils/listing-form/post-inputs';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { CheckboxRow } from '@/features/ui/CheckboxRow';
import { Chip } from '@/features/ui/Chip';
import { cleanNumber, groupIndian } from '@/features/ui/numberText';
import { TextField, type TextFieldProps } from '@/features/ui/TextField';
import { ToggleRow } from '@/features/ui/ToggleRow';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { uploadMessageColor } from '@/lib/upload';
import { SubLegend } from './parts';
import { ShownProblems } from './problems';
import { firstOptions, fitsOneRow, plainNumber } from './rowValues';

/** What every step of the draft wizard is given. */
export interface FieldsProps {
  draft: OwnerListingDraft;
  errors: Partial<Record<keyof OwnerListingDraft, string>>;
  update: (patch: Partial<OwnerListingDraft>) => void;
}

interface ReadFieldProps extends FieldProps {
  value: string;
  /** What the typed text means; the draft always holds this. */
  read: (text: string) => string;
  /** How that is written in the field once it is left. */
  show?: (value: string) => string;
  onChangeText: (value: string) => void;
}

/** A date or time typed by hand: tidied when the field is left, never while it is being typed. */
export function ReadField({
  value,
  read,
  show = (text) => text,
  onChangeText,
  ...field
}: ReadFieldProps) {
  const [typed, setTyped] = useState('');
  return (
    <Field
      {...field}
      // Something else may have changed the answer since, such as "Free now".
      value={typed !== '' && read(typed) === value ? typed : show(value)}
      onChangeText={(text) => {
        setTyped(text);
        onChangeText(read(text));
      }}
      onBlur={() => setTyped('')}
    />
  );
}

interface Option<T extends string> {
  value: T;
  label: string;
}

/** A long list opens with its first few; the rest are behind one more pill. */
interface More {
  count: number;
  label: string;
}

function MoreChip({ label, onPress }: { label: string; onPress: () => void }) {
  return <Chip label={label} isSelected={false} onPress={onPress} />;
}

interface ChoiceGroupProps<T extends string> {
  legend: string;
  options: readonly Option<T>[];
  value: T | '';
  onChange: (value: T) => void;
  error?: string;
  isOptional?: boolean;
  /** Two to four short answers sharing the row evenly, where the phone has room for their words. */
  isSegmented?: boolean;
  /** Something above already asks it; the legend is then only read out. */
  isLegendHidden?: boolean;
  /** Said under the answers. */
  hint?: string;
  more?: More;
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
  hint,
  more,
}: ChoiceGroupProps<T>) {
  const { width, fontScale } = useWindowDimensions();
  const [isAll, setAll] = useState(false);
  const isEqual = isSegmented && fitsOneRow(options, width, fontScale);
  const shown = more && !isAll ? firstOptions(options, more.count, value) : options;
  return (
    <View style={styles.group}>
      {isLegendHidden ? null : (
        <SubLegend note={isOptional ? 'Optional' : undefined}>{legend}</SubLegend>
      )}
      <View
        style={[styles.wrap, isEqual && styles.even]}
        accessibilityRole="radiogroup"
        accessibilityLabel={legend}
      >
        {shown.map((option) => (
          <Chip
            key={option.value}
            role="radio"
            label={option.label}
            isSelected={option.value === value}
            isEqual={isEqual}
            onPress={() => onChange(option.value)}
          />
        ))}
        {more && shown.length < options.length ? (
          <MoreChip label={more.label} onPress={() => setAll(true)} />
        ) : null}
      </View>
      {hint ? <Note>{hint}</Note> : null}
      <FieldError message={error} />
    </View>
  );
}

interface CheckGroupProps<T extends string> {
  legend: string;
  options: readonly Option<T>[];
  values: readonly T[];
  onChange: (values: T[]) => void;
  /** Said under the chips, e.g. what leaving them all unticked means. */
  hint?: string;
  /** The same options in the order they are drawn. What is chosen is still given back in the order of `options`. */
  drawnOptions?: readonly Option<T>[];
  /** The screen's own title asks the question. */
  isLegendHidden?: boolean;
  more?: More;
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
  more,
}: CheckGroupProps<T>) {
  const [isAll, setAll] = useState(false);
  const shown = more && !isAll ? firstOptions(drawnOptions, more.count, ...values) : drawnOptions;
  const toggle = (value: T) =>
    onChange(
      options
        .map((option) => option.value)
        .filter((each) => (each === value ? !values.includes(each) : values.includes(each))),
    );
  return (
    <View style={styles.group}>
      {isLegendHidden ? null : <SubLegend>{legend}</SubLegend>}
      <View style={styles.wrap}>
        {shown.map((option) => (
          <Chip
            key={option.value}
            role="checkbox"
            label={option.label}
            // The legend is a separate text, so each box says which question it answers.
            accessibilityLabel={`${legend}: ${option.label}`}
            isSelected={values.includes(option.value)}
            onPress={() => toggle(option.value)}
          />
        ))}
        {more && shown.length < drawnOptions.length ? (
          <MoreChip label={more.label} onPress={() => setAll(true)} />
        ) : null}
      </View>
      {hint ? <Note>{hint}</Note> : null}
    </View>
  );
}

/** A yes-or-no answer as a switch. Off until it is answered, so a No says so: the listing shows it. */
export function YesToggle({
  label,
  detail,
  value,
  onChange,
}: {
  label: string;
  detail?: string;
  value: '' | 'yes' | 'no';
  onChange: (value: 'yes' | 'no') => void;
}) {
  return (
    <ToggleRow
      label={label}
      detail={value === 'no' ? [detail, 'Your answer: No'].filter(Boolean).join('. ') : detail}
      isOn={value === 'yes'}
      onChange={(isOn) => onChange(isOn ? 'yes' : 'no')}
    />
  );
}

/** One yes-or-no statement, as a checkbox with its words beside it. */
export function CheckBox({
  label,
  detail,
  checked,
  isPlain,
  onChange,
}: {
  label: string;
  detail?: string;
  checked: boolean;
  isPlain?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <CheckboxRow
      label={label}
      detail={detail}
      isChecked={checked}
      isPlain={isPlain}
      onChange={onChange}
    />
  );
}

type FieldProps = TextFieldProps & { error?: string; isOptional?: boolean };

/** A text field with its error under it, and "(optional)" in the label where the answer can be left out. */
export function Field({ error, isOptional = false, label, ...field }: FieldProps) {
  return (
    <View style={styles.field}>
      <TextField
        label={isOptional ? `${label} (optional)` : label}
        {...field}
        hasError={Boolean(error)}
      />
      <FieldError message={error} />
    </View>
  );
}

/** Rupees, with commas drawn as they are typed and never stored. */
export function MoneyField({
  value,
  onChangeText,
  label,
  ...field
}: Omit<FieldProps, 'prefix' | 'keyboardType'>) {
  return (
    <Field
      label={label}
      accessibilityLabel={`${label}, in rupees`}
      {...field}
      prefix="₹"
      keyboardType="decimal-pad"
      value={groupIndian(plainNumber(value))}
      onChangeText={(text) => onChangeText(moneyText(cleanNumber(text, true)))}
    />
  );
}

/** An area or a length, with commas drawn as they are typed and never stored. */
export function NumberInput({ value, onChangeText, ...field }: Omit<FieldProps, 'keyboardType'>) {
  return (
    <Field
      {...field}
      keyboardType="decimal-pad"
      value={groupIndian(plainNumber(value))}
      onChangeText={(text) => onChangeText(cleanNumber(text, true))}
    />
  );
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
        problems.set(node, message);
        return () => void problems.delete(node);
      }}
      style={[textStyles.captionStrong, { color: c[uploadMessageColor(message)] }]}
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

export const fieldStyles = StyleSheet.create({
  /** Two short fields side by side; they stack where the phone or the text leaves no room. */
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  half: { flexGrow: 1, flexShrink: 1, flexBasis: 130 },
});

const styles = StyleSheet.create({
  group: { gap: 8 },
  field: { gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  even: { flexWrap: 'nowrap' },
});
