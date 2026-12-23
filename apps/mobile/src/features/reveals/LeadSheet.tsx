import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import type { LeadStatus, ReceivedContactReveal } from '@buybuild/contracts/types';
import { LEAD_NOTE_MAX, LEAD_STATUSES } from '@/features/estate/myListings';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { Sheet } from '@/features/ui/Sheet';
import { TextField } from '@/features/ui/TextField';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { confirmBlock } from './confirmBlock';
import { formatPhone, leadSubjectLine } from './contactState';
import { ReportFields, useReportForm } from './ReportForm';
import { useBlockWithUndo } from './useBlocks';
import { useSetLeadStatus } from './useReveals';

export interface LeadSheetProps {
  lead: ReceivedContactReveal;
  onClose: () => void;
}

/**
 * One lead (screen 11): Call, an enquiry's message in full, where the owner is
 * with it, and a private note.
 * The buyer never sees either. Mounted per lead, so the draft starts from
 * what the server last said.
 *
 * "Block this buyer" (App Review 1.2) asks first in a system alert, then
 * closes the sheet, since the lead leaves Leads, and offers Undo. "Report" opens
 * its form here in the sheet: a second sheet over this one is unreliable on iPhone.
 * While that form is open the pinned button sends it: a pinned Save would close
 * the sheet and lose the report.
 */
export function LeadSheet({ lead, onClose }: LeadSheetProps) {
  const c = useColors();
  const save = useSetLeadStatus();
  const { blockWithUndo, isBlocking, blockError } = useBlockWithUndo();
  const report = useReportForm({ kind: 'lead', code: lead.id });
  const [isReporting, setReporting] = useState(false);
  const [status, setStatus] = useState<LeadStatus>(lead.status);
  const [note, setNote] = useState(lead.note ?? '');
  const name = lead.buyerName ?? 'Name not given';

  const blockBuyer = () =>
    confirmBlock(lead.buyerName ?? 'this buyer', () => blockWithUndo({ from: 'lead', ref: lead.id }, onClose));

  const submit = () =>
    save.mutate({ revealId: lead.id, request: { status, note: note.trim() } }, { onSuccess: onClose });

  return (
    <Sheet
      isVisible
      title={name}
      onClose={onClose}
      footer={
        isReporting && !report.receipt ? (
          <Button
            label="Send report"
            onPress={report.send}
            disabled={report.reason === null}
            isLoading={report.isSending}
          />
        ) : (
          <Button label="Save" onPress={submit} isLoading={save.isPending} />
        )
      }
    >
      <View style={styles.block}>
        <Text style={[textStyles.title, { color: c.ink }]} selectable>
          {formatPhone(lead.buyerPhone)}
        </Text>
        <Text style={[textStyles.subheadline, { color: c.muted }]}>{leadSubjectLine(lead)}</Text>
      </View>
      {lead.kind === 'enquiry' && lead.message ? (
        <View style={styles.block}>
          <Text style={[textStyles.headline, { color: c.ink }]} accessibilityRole="header">
            Their message
          </Text>
          <Text style={[textStyles.body, { color: c.ink }]} selectable>
            {lead.message}
          </Text>
        </View>
      ) : null}
      <Button
        label={`Call ${lead.buyerName ?? 'this buyer'}`}
        variant="secondary"
        onPress={() => void Linking.openURL(`tel:${lead.buyerPhone}`)}
      />

      <View style={styles.block}>
        <Text style={[textStyles.headline, { color: c.ink }]} accessibilityRole="header">
          Status
        </Text>
        <View style={styles.chips}>
          {LEAD_STATUSES.map((entry) => (
            <Chip key={entry.id} label={entry.label} isSelected={status === entry.id} onPress={() => setStatus(entry.id)} />
          ))}
        </View>
      </View>

      <TextField
        label="Private note"
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={LEAD_NOTE_MAX}
        hint={`Only you see this. ${note.length} of ${LEAD_NOTE_MAX}.`}
      />

      {save.error ? (
        <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert">
          {save.error.message}
        </Text>
      ) : null}

      <View style={styles.chips}>
        <Button label="Block this buyer" variant="secondary" onPress={blockBuyer} isLoading={isBlocking} />
        <Button
          label={isReporting ? 'Hide report' : 'Report'}
          variant="secondary"
          onPress={() => setReporting((shown) => !shown)}
          isExpanded={isReporting}
        />
      </View>
      {blockError ? (
        <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert">
          {blockError.message}
        </Text>
      ) : null}
      {isReporting ? (
        <View style={styles.report}>
          <ReportFields form={report} />
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  block: { gap: 6 },
  report: { gap: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
