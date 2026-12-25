import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { BlockedNotice } from '@/features/account/BlockedNotice';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { ChoiceBoxes } from '@/features/estate/ChoiceBoxes';
import { Chip } from '@/features/ui/Chip';
import { Icon } from '@/features/ui/Icon';
import { TextField } from '@/features/ui/TextField';
import { toneColors, type SectionTone } from '@/features/ui/tone';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { REPORT_COPY, type ReportBody, type ReportSubject } from './reportSubjects';
import { receiptWords } from './revealWords';
import { useReport } from './useBlocks';

const NOTE_MAX = 500;
/** Two lines, as drawn. */
const NOTE_HEIGHT = 80;
/** Three reasons share one row, the longest given the most of it. */
const THIRDS = [1, 0.94, 1.22];

/** One report's draft and request, so the caller can put "Send report" where its own layout wants it. */
export function useReportForm(subject: ReportSubject) {
  const [reason, setReason] = useState<ReportBody['reason'] | null>(null);
  const [note, setNote] = useState('');
  const report = useReport(subject);
  const block = useAccountBlock();
  // The section it is made from: a business's page, a product's page, or Properties for the rest.
  const tone: SectionTone = subject.kind === 'provider' ? 'services' : subject.kind === 'material' || subject.kind === 'seller' ? 'materials' : 'properties';

  const send = () => {
    if (reason === null) return;
    report.mutate({ reason, ...(note.trim() ? { note: note.trim() } : {}) });
  };

  return {
    copy: REPORT_COPY[subject.kind],
    tone,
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
  // Enlarged text needs whole chips that wrap, not a third of the row each.
  const isRow = useWindowDimensions().fontScale <= 1.15 && copy.reasons.length === THIRDS.length;

  if (form.block) return <BlockedNotice block={form.block} onLeave={onLeave} />;

  return (
    <View>
      {receipt ? (
        <ReportSent words={receiptWords(receipt === 'received' ? copy.received : copy.alreadyReported)} tone={form.tone} />
      ) : (
        <>
          <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
            {copy.question}
          </Text>
          {isRow ? (
            <View style={styles.row}>
              <ChoiceBoxes
                question={copy.question}
                role="radio"
                height={48}
                textStyle={textStyles.noteStrong}
                options={copy.reasons.map((entry, index) => ({ ...entry, weight: THIRDS[index] }))}
                isOn={(id) => form.reason === id}
                onPress={form.setReason}
              />
            </View>
          ) : (
            <View style={styles.reasons} accessibilityRole="radiogroup" accessibilityLabel={copy.question}>
              {copy.reasons.map((entry) => (
                <Chip
                  key={entry.id}
                  label={entry.label}
                  role="radio"
                  isSelected={form.reason === entry.id}
                  onPress={() => form.setReason(entry.id)}
                />
              ))}
            </View>
          )}
          <View style={styles.note}>
            <TextField
              label="Anything our team should know? (optional)"
              value={form.note}
              onChangeText={form.setNote}
              multiline
              multilineHeight={NOTE_HEIGHT}
              maxLength={NOTE_MAX}
              hint={copy.hint}
            />
          </View>
        </>
      )}
      {form.error ? (
        <Text style={[textStyles.body, styles.error, { color: c.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {form.error.message}
        </Text>
      ) : null}
    </View>
  );
}

function ReportSent({ words, tone }: { words: string; tone: SectionTone }) {
  const c = useColors();
  useEffect(() => AccessibilityInfo.announceForAccessibility(words), [words]);
  return (
    <View style={[styles.sent, { backgroundColor: toneColors(tone).pale }]}>
      <View style={[styles.tick, { backgroundColor: c.page }]}>
        <Icon name="check" size={32} color={c.ink} />
      </View>
      <Text style={[textStyles.title, styles.thanks, { color: c.ink }]} accessibilityRole="header">
        {words}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { marginTop: 12 },
  reasons: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  note: { marginTop: 22 },
  error: { marginTop: 12 },
  sent: { padding: 20, borderRadius: radius.card, borderCurve: 'continuous' },
  tick: { width: 56, height: 56, borderRadius: radius.card, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  thanks: { marginTop: 16 },
});
