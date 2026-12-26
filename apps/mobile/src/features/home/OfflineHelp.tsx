import { StyleSheet, View } from 'react-native';
import { IconRow } from '@/features/account/IconRow';
import { NoteCard } from '@/features/account/NoteCard';
import { RowCard } from '@/features/account/RowCard';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { pageEdge } from '@/lib/theme';

/** Under a whole page that could not load without internet: what to check, and that nothing is lost. */
export function OfflineHelp() {
  return (
    <View style={styles.all}>
      <SectionTitle title="Check these first" />
      <RowCard>
        <IconRow icon="bolt" title="Mobile data or Wi-Fi" detail="Is one of them switched on?" />
        <IconRow icon="block" title="Flight mode" detail="It must be off" />
        <IconRow icon="pin" title="Weak signal" detail="Step outside or near a window" />
      </RowCard>
      <NoteCard
        icon="check"
        tone="good"
        title="Nothing is lost"
        message="What you saved will be here when you are back."
      />
    </View>
  );
}

const styles = StyleSheet.create({ all: { paddingHorizontal: pageEdge, gap: 12 } });
