import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RadioRow } from '@/features/ui/RadioRow';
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
    <View>
      {receipt ? (
        <Text style={[textStyles.labelStrong, { color: c.ink }]} accessibilityLiveRegion="polite">
          {receipt === 'received' ? copy.received : copy.alreadyReported}
        </Text>
      ) : (
        <>
          <Text style={[textStyles.labelStrong, { color: c.ink }]} accessibilityRole="header">
            {copy.question}
          </Text>
          <View style={styles.reasons} accessibilityRole="radiogroup" accessibilityLabel={copy.question}>
            {copy.reasons.map((entry) => (
              <RadioRow
                key={entry.id}
                label={entry.label}
                isSelected={form.reason === entry.id}
                onSelect={() => form.setReason(entry.id)}
              />
            ))}
          </View>
          <View style={styles.note}>
            <TextField
              label="Anything our team should know? (optional)"
              value={form.note}
              onChangeText={form.setNote}
              multiline
              multilineHeight={96}
              maxLength={NOTE_MAX}
              hint={copy.hint}
            />
          </View>
        </>
      )}
      {form.error ? (
        <Text style={[textStyles.body, styles.error, { color: c.danger }]} accessibilityRole="alert">
          {form.error.message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  reasons: { marginTop: 4 },
  note: { marginTop: 20 },
  error: { marginTop: 12 },
});
