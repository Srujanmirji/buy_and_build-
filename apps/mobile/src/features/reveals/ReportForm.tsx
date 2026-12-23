import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Chip } from '@/features/ui/Chip';
import { TextField } from '@/features/ui/TextField';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { REPORT_COPY, type ReportBody, type ReportSubject } from './reportSubjects';
import { useReport } from './useBlocks';

const NOTE_MAX = 500;

/** One report's draft and request, so the caller can put "Send report" where its own layout wants it. */
export function useReportForm(subject: ReportSubject) {
  const [reason, setReason] = useState<ReportBody['reason'] | null>(null);
  const [note, setNote] = useState('');
  const report = useReport(subject);

  const send = () => {
    if (reason === null) return;
    report.mutate({ reason, ...(note.trim() ? { note: note.trim() } : {}) });
  };

  return {
    copy: REPORT_COPY[subject.kind],
    reason,
    setReason,
    note,
    setNote,
    send,
    receipt: report.data?.status,
    isSending: report.isPending,
    error: report.error,
  };
}

/** Why, and anything more; once sent, the thanks. Used by "Report or block" and by a lead's sheet. */
export function ReportFields({ form }: { form: ReturnType<typeof useReportForm> }) {
  const c = useColors();
  const { copy, receipt } = form;

  return (
    <>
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
                  isSelected={form.reason === entry.id}
                  onPress={() => form.setReason(entry.id)}
                />
              ))}
            </View>
          </View>
          <TextField
            label="Anything our team should know? (optional)"
            value={form.note}
            onChangeText={form.setNote}
            multiline
            maxLength={NOTE_MAX}
            hint={copy.hint}
          />
        </>
      )}
      {form.error ? (
        <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert">
          {form.error.message}
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
