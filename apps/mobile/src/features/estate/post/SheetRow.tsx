import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import type { IconName } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import { IconRow } from '../IconRow';
import { FieldError } from './fields';

interface SheetRowProps {
  icon: IconName;
  title: string;
  /** The answer so far; empty says "Not added". */
  value: string;
  /** A problem with an answer in the sheet. Said under the row too, as the sheet is closed. */
  error?: string;
  /** The questions, shown in the sheet. */
  children: ReactNode;
}

/** Optional details behind a row: "Khata ... A khata". Tapping it opens the questions in a sheet. */
export function SheetRow({ icon, title, value, error, children }: SheetRowProps) {
  const [isOpen, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <View>
      <IconRow icon={icon} title={title} note={value || 'Not added'} onPress={() => setOpen(true)} />
      <FieldError message={error} />
      <Sheet isVisible={isOpen} title={title} onClose={close} footer={<Button label="Done" onPress={close} />}>
        <View style={styles.questions}>{children}</View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  questions: { gap: 20 },
});
