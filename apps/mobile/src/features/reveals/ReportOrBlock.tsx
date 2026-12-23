import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { minTouch, textStyles } from '@/lib/theme';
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

  return (
    <>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={about ? `Report or block ${about}` : undefined}
        style={styles.link}
        hitSlop={8}
      >
        <Text style={[textStyles.subheadline, styles.underline, { color: c.muted }]}>Report or block</Text>
      </Pressable>

      <Sheet
        isVisible={isOpen}
        title="Report or block"
        onClose={() => setOpen(false)}
        footer={
          form.receipt ? null : (
            <Button label="Send report" onPress={form.send} disabled={form.reason === null} isLoading={form.isSending} />
          )
        }
      >
        <ReportFields form={form} />

        <View style={[styles.block, styles.divider, { borderTopColor: c.border }]}>
          <Text style={[textStyles.headline, { color: c.ink }]} accessibilityRole="header">
            {copy.blockTitle}
          </Text>
          <Text style={[textStyles.subheadline, { color: c.muted }]}>{copy.blockText}</Text>
          <Button label="Block" variant="secondary" onPress={blockPoster} isLoading={isBlocking} />
          {blockError ? (
            <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert">
              {blockError.message}
            </Text>
          ) : null}
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  link: { minHeight: minTouch, justifyContent: 'center', alignSelf: 'flex-start' },
  underline: { textDecorationLine: 'underline' },
  block: { gap: 8 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16 },
});
