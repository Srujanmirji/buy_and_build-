import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { TextLink } from '@/features/ui/TextLink';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { confirmBlock } from './confirmBlock';
import { ReportFields, useReportForm } from './ReportForm';
import { REPORT_COPY, type BlockableSubject } from './reportSubjects';
import { useBlockWithUndo } from './useBlocks';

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
  const form = useReportForm(subject);
  const { blockWithUndo, isBlocking, blockError } = useBlockWithUndo();

  const open = () => (user === null ? router.push(`/auth?next=${encodeURIComponent(path)}`) : setOpen(true));

  const blockPoster = () =>
    confirmBlock(
      copy.whom,
      () => blockWithUndo({ from: subject.kind, ref: subject.code }, () => setOpen(false)),
      copy.confirmText,
    );

  const label = subject.kind === 'listing' ? 'Report this listing' : 'Report or block';

  return (
    <>
      <View style={styles.link}>
        <TextLink label={label} variant="low" onPress={open} accessibilityLabel={about ? `Report or block ${about}` : undefined} />
      </View>

      <Sheet isVisible={isOpen} title="Report or block" onClose={() => setOpen(false)}>
        <View style={styles.sheet}>
          <ReportFields form={form} />
          {form.receipt ? null : (
            <View style={styles.send}>
              <Button label="Send report" onPress={form.send} disabled={form.reason === null} isLoading={form.isSending} />
            </View>
          )}

          <View style={styles.block}>
            <View style={styles.words}>
              <Text style={[textStyles.labelStrong, { color: c.ink }]} accessibilityRole="header">
                {copy.blockTitle}
              </Text>
              <Text style={[textStyles.caption, { color: c.muted }]}>{copy.blockText}</Text>
            </View>
            {/* The small button aligns itself to the top; the box centres it on the words. */}
            <View>
              <Button label="Block" variant="secondary" size="pill" onPress={blockPoster} isLoading={isBlocking} />
            </View>
          </View>
          {blockError ? (
            <Text style={[textStyles.body, styles.error, { color: c.danger }]} accessibilityRole="alert">
              {blockError.message}
            </Text>
          ) : null}
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: 'flex-start' },
  // With the sheet's own 48 below it, the 56 the design leaves.
  sheet: { paddingBottom: 8 },
  send: { marginTop: 24 },
  block: { marginTop: 36, flexDirection: 'row', alignItems: 'center', gap: 20 },
  words: { flex: 1, gap: 4 },
  error: { marginTop: 12 },
});
