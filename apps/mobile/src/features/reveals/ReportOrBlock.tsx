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

/**
 * "Report or block" on property details (screen 5), a business's page, a post on
 * the requirements board and a response to a requirement (App Review 1.2). A tap
 * opens one sheet: report it to our team, or block the person behind it. Each
 * works without the other; they are told about neither.
 *
 * `about` says which one, for a screen reader, where a screen has many.
 */
export function ReportOrBlock({ subject, about }: { subject: BlockableSubject; about?: string }) {
  const copy = REPORT_COPY[subject.kind];
  const c = useColors();
  const { user } = useSession();
  const path = usePathname();
  const [isOpen, setOpen] = useState(false);
  const [isBlockOpen, setBlockOpen] = useState(false);
  const form = useReportForm(subject);
  // A page of one thing draws the link in the middle; in a card of a list it sits at the left.
  const isPageFoot = subject.kind === 'listing' || subject.kind === 'provider';

  const open = () => (user === null ? router.push(`/auth?next=${encodeURIComponent(path)}`) : setOpen(true));

  return (
    <>
      <View style={isPageFoot ? styles.centred : styles.link}>
        <TextLink label="Report or block" variant="low" onPress={open} accessibilityLabel={about ? `Report or block ${about}` : undefined} />
      </View>

      <Sheet isVisible={isOpen} title="Report or block" onClose={() => setOpen(false)}>
        <View>
          <ReportFields form={form} />
          {form.receipt ? null : (
            <View style={styles.send}>
              <Button label="Send report" onPress={form.send} disabled={form.reason === null} isLoading={form.isSending} />
            </View>
          )}

          <View style={[styles.block, { backgroundColor: c.surface }]}>
            <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
              {copy.blockTitle}
            </Text>
            <View style={styles.row}>
              <Text style={[textStyles.note, styles.words, { color: c.ink }]}>{copy.blockText}</Text>
              <View style={styles.button}>
                <Button label="Block" variant="destructive" onPress={() => setBlockOpen(true)} />
              </View>
            </View>
          </View>
        </View>
      </Sheet>
      <BlockSheet
        isVisible={isBlockOpen}
        kind={subject.kind}
        request={{ from: subject.kind, ref: subject.code }}
        whom={copy.whom}
        onBlocked={() => setOpen(false)}
        onClose={() => setBlockOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: 'flex-start' },
  centred: { alignSelf: 'center' },
  send: { marginTop: 18 },
  block: { marginTop: 24, padding: 16, borderRadius: radius.card, borderCurve: 'continuous' },
  // At the largest text sizes the button drops under the words rather than splitting "Block".
  row: { marginTop: 4, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 120 },
  button: { minWidth: 104, flexShrink: 0 },
});
