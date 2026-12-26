import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { IconRow } from '@/features/account/IconRow';
import { RowCard } from '@/features/account/RowCard';
import { Badge } from '@/features/ui/Badge';
import { FactRows } from '@/features/ui/FactRows';
import { HousePanel } from '@/features/ui/HousePanel';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { pageEdge, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

export interface SentPageProps {
  title: string;
  message: string;
  /** What it is about, on a tag. */
  tag: string;
  /** "Sent today, 10:20 am". */
  sent: string;
  /** The person's own words, or the product they asked about. */
  words: string;
  facts: { label: string; value: string }[];
  /** Where the answer comes. */
  answer: { title: string; detail: string };
  onLeave: () => void;
  /** Buttons. */
  children: ReactNode;
}

/** Once our team has a message: what was sent, the number the server gave it, and what happens next. */
export function SentPage({ title, message, tag, sent, words, facts, answer, onLeave, children }: SentPageProps) {
  const c = useColors();
  const bottomInset = useBottomInset();
  const { isScrolled, scrolling } = useScrolled();
  return (
    <View style={[styles.fill, { backgroundColor: c.surface }]}>
      <ScrollView {...scrolling} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingBottom: 32 + bottomInset }}>
        <ScreenHeader leading="back" onLeading={onLeave} title="Help" />
        <View style={styles.sides}>
          <HousePanel look="good" icon="check" title={title} message={message} />
          <OverlapCard>
            <View style={styles.top}>
              <Badge label={tag} tone="tint" />
              <Text style={[textStyles.note, { color: c.muted }]}>{sent}</Text>
            </View>
            <Text style={[textStyles.body, styles.words, { color: c.ink, borderBottomColor: c.line }]} selectable>
              {words}
            </Text>
            <FactRows facts={facts} />
          </OverlapCard>
          <View style={styles.next}>
            <SectionTitle title="What happens next" />
            <RowCard>
              <IconRow icon="eye" title="We read it" detail="Someone from our team" />
              <IconRow icon="mail" title={answer.title} detail={answer.detail} />
            </RowCard>
          </View>
          <View style={styles.actions}>{children}</View>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sides: { paddingHorizontal: pageEdge },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  words: { marginTop: 10, paddingBottom: 12, marginBottom: 4, borderBottomWidth: 1 },
  next: { marginTop: 20, gap: 10 },
  actions: { marginTop: 16, gap: 10 },
});
