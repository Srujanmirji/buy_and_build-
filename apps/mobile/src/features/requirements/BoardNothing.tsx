import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import type { IconName } from '@/features/ui/Icon';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { pageEdge, radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface Props {
  icon: IconName;
  title: string;
  message: string;
  action?: { label: string; onPress: () => void; isLoading?: boolean };
  /** Over the rows. */
  rowsTitle?: string;
  /** `IconRow`s, for what can be done instead. */
  children?: ReactNode;
}

/** Nothing on the board or in the answers: why, and somewhere to go. */
export function BoardNothing({ icon, title, message, action, rowsTitle, children }: Props) {
  const c = useColors();
  return (
    <View style={styles.page}>
      <HousePanel icon={icon} title={title} message={message}>
        {action ? <Button {...action} /> : null}
      </HousePanel>
      {rowsTitle ? <SectionTitle title={rowsTitle} /> : null}
      {children ? <View style={[styles.rows, { backgroundColor: c.page }]}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: pageEdge, paddingTop: 16, gap: 12 },
  rows: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
});
