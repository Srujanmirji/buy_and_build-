import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import { BlockedNotice } from '@/features/account/BlockedNotice';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { TextField } from '@/features/ui/TextField';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { InfoRow, RadioList } from './CardParts';
import { REPORT_COPY, reportWhy, type ReportBody, type ReportSubject } from './reportSubjects';
import { receiptWords } from './revealWords';
import { useReport } from './useBlocks';

const NOTE_MAX = 500;
/** Two lines, as drawn. */
const NOTE_HEIGHT = 80;

/** One report's draft and request, so the caller can put "Send report" where its own layout wants it. */
export function useReportForm(subject: ReportSubject) {
  const [reason, setReason] = useState<ReportBody['reason'] | null>(null);
  const [note, setNote] = useState('');
  const report = useReport(subject);
  const block = useAccountBlock();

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
    /** The server would refuse it, so the notice stands where the form was. */
    block,
    /** Nothing left to send: the caller draws no "Send report". */
    isClosed: block !== null || report.data !== undefined,
    isSending: report.isPending,
    error: report.error,
  };
}

/** "Send report", with the reason it is off said above it. */
export function SendReportButton({
  form,
  onPress = form.send,
}: {
  form: ReturnType<typeof useReportForm>;
  /** For a sheet that does more than send. */
  onPress?: () => void;
}) {
  const c = useColors();
  const why = reportWhy(form.reason);
  return (
    <View style={styles.send}>
      {why ? <Text style={[textStyles.note, styles.why, { color: c.muted }]}>{why}</Text> : null}
      <Button
        label="Send report"
        onPress={onPress}
        disabled={why !== ''}
        accessibilityHint={why || undefined}
        isLoading={form.isSending}
      />
    </View>
  );
}

/** Why, and anything more; once sent, the thanks (boards ReportListing and ReportSent). Used by "Report or block", a product's report and a lead's sheet. */
export function ReportFields({
  form,
  onLeave,
}: {
  form: ReturnType<typeof useReportForm>;
  /** Closes the sheet this is in, before the help page opens. */
  onLeave?: () => void;
}) {
  const c = useColors();
  const { copy, receipt } = form;
  useAnnounce(form.error?.message ?? '');

  if (form.block) return <BlockedNotice block={form.block} onLeave={onLeave} />;
  if (receipt) return <ReportSent form={form} onLeave={onLeave} />;

  return (
    <View style={styles.form}>
      <Text style={[textStyles.rowTitle, { color: c.ink }]} accessibilityRole="header">
        {copy.question}
      </Text>
      <View style={[styles.card, { backgroundColor: c.page }]}>
        <RadioList<ReportBody['reason']>
          question={copy.question}
          options={copy.reasons}
          selected={form.reason}
          onSelect={form.setReason}
        />
      </View>
      <TextField
        label="Tell us more, if you like"
        placeholder="What did you notice?"
        value={form.note}
        onChangeText={form.setNote}
        multiline
        multilineHeight={NOTE_HEIGHT}
        maxLength={NOTE_MAX}
        hint={`${form.note.length} of ${NOTE_MAX} letters. ${copy.hint}`}
      />
      {form.error ? (
        <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {form.error.message}
        </Text>
      ) : null}
    </View>
  );
}

function ReportSent({ form, onLeave }: { form: ReturnType<typeof useReportForm>; onLeave?: () => void }) {
  const c = useColors();
  const { copy, receipt } = form;
  const words = receiptWords(receipt === 'received' ? copy.received : copy.alreadyReported);
  const told = copy.reasons.find((entry) => entry.id === form.reason)?.label;
  useEffect(() => AccessibilityInfo.announceForAccessibility(words), [words]);
  return (
    <View style={styles.form}>
      <HousePanel
        look="good"
        icon="check"
        title={receipt === 'received' ? 'Thank you, we have it' : 'We have it already'}
        message={words}
      />
      {told ? (
        <View style={[styles.card, { backgroundColor: c.page }]}>
          <InfoRow icon="flag" title={told} note="What you told us" />
        </View>
      ) : null}
      {onLeave ? <Button label="Keep looking" onPress={onLeave} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 12 },
  send: { gap: 10 },
  why: { textAlign: 'center' },
  card: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: radius.card, borderCurve: 'continuous' },
});
