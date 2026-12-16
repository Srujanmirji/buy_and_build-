import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { Sheet } from '@/features/ui/Sheet';
import { TextField } from '@/features/ui/TextField';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { minTouch, textStyles } from '@/lib/theme';
import { announceBlocked, confirmBlock } from './confirmBlock';
import { REPORT_COPY, type ReportBody, type ReportSubject } from './reportSubjects';
import { useBlock, useReport, useUnblock } from './useBlocks';

const NOTE_MAX = 500;

/**
 * "Report or block" on property details (screen 5) and on a business's page
 * (App Review 1.2). A tap opens one sheet: report it to our team, or block the
 * person behind it. Each works without the other; they are told about neither.
 */
export function ReportOrBlock({ subject }: { subject: ReportSubject }) {
  const copy = REPORT_COPY[subject.kind];
  const c = useColors();
  const { user } = useSession();
  const path = usePathname();
  const [isOpen, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportBody['reason'] | null>(null);
  const [note, setNote] = useState('');
  const report = useReport(subject);
  const block = useBlock();
  const unblock = useUnblock();

  const open = () => (user === null ? router.push(`/auth?next=${encodeURIComponent(path)}`) : setOpen(true));

  const send = () => {
    if (reason === null) return;
    report.mutate({ reason, ...(note.trim() ? { note: note.trim() } : {}) });
  };

  const blockPoster = () =>
    confirmBlock(copy.whom, () =>
      block.mutate(
        { from: subject.kind, ref: subject.code },
        {
          onSuccess: (person) => {
            setOpen(false);
            announceBlocked(person, () => unblock.mutate(person.id));
          },
        },
      ),
    );

  const receipt = report.data?.status;

  return (
    <>
      <Pressable onPress={open} accessibilityRole="button" style={styles.link} hitSlop={8}>
        <Text style={[textStyles.subheadline, styles.underline, { color: c.muted }]}>Report or block</Text>
      </Pressable>

      <Sheet
        isVisible={isOpen}
        title="Report or block"
        onClose={() => setOpen(false)}
        footer={
          receipt ? null : (
            <Button label="Send report" onPress={send} disabled={reason === null} isLoading={report.isPending} />
          )
        }
      >
        {receipt ? (
          <Text style={[textStyles.headline, { color: c.ink }]} accessibilityLiveRegion="polite">
            {receipt === 'received' ? copy.received : copy.alreadyReported}
          </Text>
        ) : (
          <>
            <View style={styles.block}>
              <Text style={[textStyles.headline, { color: c.ink }]} accessibilityRole="header">
                {copy.question}
              </Text>
              <View style={styles.chips}>
                {copy.reasons.map((entry) => (
                  <Chip
                    key={entry.id}
                    label={entry.label}
                    isSelected={reason === entry.id}
                    onPress={() => setReason(entry.id)}
                  />
                ))}
              </View>
            </View>
            <TextField
              label="Anything our team should know? (optional)"
              value={note}
              onChangeText={setNote}
              multiline
              maxLength={NOTE_MAX}
              hint={copy.hint}
            />
          </>
        )}
        {report.error ? (
          <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert">
            {report.error.message}
          </Text>
        ) : null}

        <View style={[styles.block, styles.divider, { borderTopColor: c.border }]}>
          <Text style={[textStyles.headline, { color: c.ink }]} accessibilityRole="header">
            {copy.blockTitle}
          </Text>
          <Text style={[textStyles.subheadline, { color: c.muted }]}>
            They can’t reveal your number or send you enquiries. They are not told.
          </Text>
          <Button label="Block" variant="secondary" onPress={blockPoster} isLoading={block.isPending} />
          {block.error ? (
            <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert">
              {block.error.message}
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16 },
});
