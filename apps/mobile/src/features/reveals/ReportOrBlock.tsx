import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { TextLink } from '@/features/ui/TextLink';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { BlockSheet } from './BlockSheet';
import { ReportFields, useReportForm } from './ReportForm';
import { REPORT_COPY, type BlockableSubject } from './reportSubjects';

interface ReportOrBlockProps {
  subject: BlockableSubject;
  about?: string;
  summary?: { price: string; title: string };
  onBlocked?: () => void;
}

/**
 * "Report or block" on property details (screen 5), a business's page, a post on
 * the requirements board and a response to a requirement (App Review 1.2). A tap
 * opens one sheet: report it to our team, or block the person behind it. Each
 * works without the other; they are told about neither.
 *
 * `about` says which one, for a screen reader, where a screen has many.
 * `summary` names it again at the top of the sheet. `onBlocked` runs once the
 * block's confirmation is left without Undo: running it sooner would take that
 * confirmation away with whatever the link sits in.
 */
export function ReportOrBlock({ subject, about, summary, onBlocked }: ReportOrBlockProps) {
  const copy = REPORT_COPY[subject.kind];
  const c = useColors();
  const { user } = useSession();
  const path = usePathname();
  const [isOpen, setOpen] = useState(false);
  const [isBlockOpen, setBlockOpen] = useState(false);
  const form = useReportForm(subject);
  // A page of one thing draws the link in the middle; in a card of a list it sits at the left.
  const isPageFoot = subject.kind === 'listing' || subject.kind === 'provider' || subject.kind === 'project' || subject.kind === 'builder';

  const open = () => (user === null ? router.push(`/auth?next=${encodeURIComponent(path)}`) : setOpen(true));

  return (
    <>
      <View style={isPageFoot ? styles.centred : styles.link}>
        <TextLink label="Report or block" variant="low" onPress={open} accessibilityLabel={about ? `Report or block ${about}` : undefined} />
      </View>

      <Sheet isVisible={isOpen} title="Report or block" onClose={() => setOpen(false)}>
        <View>
          {summary ? (
            <View style={[styles.summary, { backgroundColor: c.propertiesPale }]} accessible>
              <Text style={[textStyles.heading, { color: c.ink }]}>{summary.price}</Text>
              <Text style={[textStyles.bodySmall, { color: c.ink }]}>{summary.title}</Text>
            </View>
          ) : null}
          <ReportFields form={form} onLeave={() => setOpen(false)} />
          {form.isClosed ? null : (
            <View style={styles.send}>
              <Button label="Send report" onPress={form.send} disabled={form.reason === null} isLoading={form.isSending} />
            </View>
          )}

          <BlockPanel subject={subject} onPress={() => setBlockOpen(true)} />
        </View>
      </Sheet>
      <BlockSheet
        isVisible={isBlockOpen}
        kind={subject.kind}
        request={{ from: subject.kind, ref: subject.code }}
        whom={copy.whom}
        onBlocked={() => setOpen(false)}
        onClose={(outcome) => {
          setBlockOpen(false);
          if (outcome === 'blocked') onBlocked?.();
        }}
      />
    </>
  );
}

function BlockPanel({ subject, onPress }: { subject: BlockableSubject; onPress: () => void }) {
  const copy = REPORT_COPY[subject.kind];
  const c = useColors();
  // A post's longer words are drawn with the button under them.
  const isStacked = subject.kind === 'requirement';

  return (
    <View style={[styles.block, isStacked && styles.blockStacked, { backgroundColor: c.surface }]}>
      <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
        {copy.blockTitle}
      </Text>
      <View style={isStacked ? styles.column : styles.row}>
        <Text style={[textStyles.note, !isStacked && styles.words, { color: c.ink }]}>{copy.blockText}</Text>
        <View style={!isStacked && styles.button}>
          <Button label="Block" variant="destructive" onPress={onPress} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: 'flex-start' },
  centred: { alignSelf: 'center' },
  // Up by 4 of the sheet's own 12, as drawn under the title.
  summary: {
    marginTop: -4,
    marginBottom: 20,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  send: { marginTop: 18 },
  block: { marginTop: 24, padding: 16, borderRadius: radius.card, borderCurve: 'continuous' },
  blockStacked: { marginTop: 22 },
  column: { marginTop: 6, gap: 14 },
  // At the largest text sizes the button drops under the words rather than splitting "Block".
  row: { marginTop: 4, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 120 },
  button: { minWidth: 104, flexShrink: 0 },
});
