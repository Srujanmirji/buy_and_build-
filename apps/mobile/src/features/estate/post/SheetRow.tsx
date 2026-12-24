import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatINR, parseRupeesToPaise } from '@buybuild/utils/formatters';
import { moneyText } from '@buybuild/utils/listing-form/post-inputs';
import { Button } from '@/features/ui/Button';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { Sheet } from '@/features/ui/Sheet';
import { Field, FieldError } from './fields';
import { Block, RowCard, RowItem } from './parts';

interface SheetRowProps {
  title: string;
  /** The answer so far; empty says "Add", and null says nothing (it is not known yet). */
  value: string | null;
  subtitle?: string;
  /** A problem with an answer in the sheet. Said under the row too, as the sheet is closed. */
  error?: string;
  /** The questions, shown in the sheet. */
  children: ReactNode;
}

/** Optional details behind a row: "Parking ... 2 cars". Tapping it opens the questions in a sheet. */
export function SheetRow({ title, value, subtitle, error, children }: SheetRowProps) {
  const [isOpen, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <RowItem>
      <DisclosureRow title={title} subtitle={subtitle} value={value === null ? undefined : value || 'Add'} onPress={() => setOpen(true)} />
      <RowError message={error} />
      <Sheet isVisible={isOpen} title={title} onClose={close} footer={<Button label="Done" onPress={close} />}>
        <View style={styles.questions}>{children}</View>
      </Sheet>
    </RowItem>
  );
}

/** A row's problem, kept off the line under it. */
export function RowError({ message }: { message?: string }) {
  return message ? (
    <View style={styles.error}>
      <FieldError message={message} />
    </View>
  ) : null;
}

/** Rows in one card under their heading, all optional: "Other amounts". */
export function RowGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <Block title={title} isOptional>
      <RowCard>{children}</RowCard>
    </Block>
  );
}

interface MoneyRowProps {
  title: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

/** An amount as a row shows it: "₹2,00,000", or as typed when it cannot be read yet. */
export function moneyValue(text: string): string {
  const paise = parseRupeesToPaise(text);
  return paise === null ? text.trim() : formatINR(paise);
}

/** One optional amount in rupees behind a row. */
export function MoneyRow({ title, value, onChange, error }: MoneyRowProps) {
  return (
    <SheetRow title={title} value={moneyValue(value)} error={error}>
      <Field label={title} prefix="₹" keyboardType="decimal-pad" value={value} onChangeText={(text) => onChange(moneyText(text))} error={error} />
    </SheetRow>
  );
}

const styles = StyleSheet.create({
  questions: { gap: 24 },
  error: { paddingBottom: 12 },
});
