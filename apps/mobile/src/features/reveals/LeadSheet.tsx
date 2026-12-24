import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import type { LeadStatus, ReceivedContactReveal } from '@buybuild/contracts/types';
import { LEAD_NOTE_MAX, LEAD_STATUSES, shortTitle } from '@/features/estate/myListings';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { Sheet } from '@/features/ui/Sheet';
import { TextField } from '@/features/ui/TextField';
import { TextLink } from '@/features/ui/TextLink';
import { useColors } from '@/lib/useColors';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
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

/** The note's length is worth saying only once it is close to the most the API takes. */
const NOTE_NEARLY_FULL = LEAD_NOTE_MAX - 50;

/**
 * One lead: Call, an enquiry's message in full, where the owner is with it,
 * and a private note.
 * The buyer never sees either. Mounted per lead, so the draft starts from
 * what the server last said.
 *
 * "Block this buyer" (App Review 1.2) asks first in a system alert, then
 * closes the sheet, since the lead leaves Leads, and offers Undo. "Report this
 * buyer" swaps the lead for its form here in the sheet: a second sheet over this
 * one is unreliable on iPhone. The pinned button then sends the report: a pinned
 * Save would close the sheet and lose it. The status and note typed so far stay.
 */
export function LeadSheet({ lead, onClose }: LeadSheetProps) {
  const c = useColors();
  const save = useSetLeadStatus();
  const { blockWithUndo, isBlocking, blockError } = useBlockWithUndo();
  const report = useReportForm({ kind: 'lead', code: lead.id });
  // While typing, only the main button stays under the field: the links would leave it no room.
  const isTyping = useKeyboardInset() > 0;
  const [isReporting, setReporting] = useState(false);
  const [status, setStatus] = useState<LeadStatus>(lead.status);
  const [note, setNote] = useState(lead.note ?? '');
  const who = lead.buyerName ?? 'this buyer';

  const blockBuyer = () => confirmBlock(who, () => blockWithUndo({ from: 'lead', ref: lead.id }, onClose));

  const submit = () =>
    save.mutate({ revealId: lead.id, request: { status, note: note.trim() } }, { onSuccess: onClose });

  const reportFooter = (
    <View style={styles.footer}>
      {report.receipt ? null : (
        <Button label="Send report" onPress={report.send} disabled={report.reason === null} isLoading={report.isSending} />
      )}
      {isTyping ? null : (
        <View style={styles.links}>
          <TextLink label="Hide report" variant="low" onPress={() => setReporting(false)} />
        </View>
      )}
    </View>
  );

  const leadFooter = (
    <View style={styles.footer}>
      {save.error ?? blockError ? (
        <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
          {(save.error ?? blockError)?.message}
        </Text>
      ) : null}
      <Button label="Save" onPress={submit} isLoading={save.isPending} />
      {isTyping ? null : (
        <View style={styles.links}>
          <TextLink label="Block this buyer" variant="low" onPress={blockBuyer} isDisabled={isBlocking} />
          <TextLink label="Report this buyer" variant="low" onPress={() => setReporting(true)} />
          <Text style={[textStyles.caption, { color: c.muted }]} selectable>
            {formatPhone(lead.buyerPhone)}
          </Text>
        </View>
      )}
    </View>
  );

  return (
    <Sheet isVisible title={lead.buyerName ?? 'Name not given'} onClose={onClose} footer={isReporting ? reportFooter : leadFooter}>
      {isReporting ? (
        <ReportFields form={report} />
      ) : (
        <View style={styles.lead}>
          <Text style={[textStyles.body, { color: c.muted }]}>{leadSubjectLine({ ...lead, subjectName: shortTitle(lead.subjectName) })}</Text>
          {lead.kind === 'enquiry' && lead.message ? (
            <Text style={[textStyles.headingLight, styles.message, { color: c.ink }]} selectable>
              “{lead.message}”
            </Text>
          ) : null}
          <View style={styles.call}>
            <Button
              label={`Call ${who}`}
              icon="phone"
              variant="secondary"
              onPress={() => void Linking.openURL(`tel:${lead.buyerPhone}`)}
            />
          </View>

          <Text style={[textStyles.labelStrong, styles.group, { color: c.ink }]} accessibilityRole="header">
            Status
          </Text>
          <View style={styles.chips}>
            {LEAD_STATUSES.map((entry) => (
              <Chip key={entry.id} label={entry.label} isSelected={status === entry.id} onPress={() => setStatus(entry.id)} />
            ))}
          </View>

          <View style={styles.group}>
            <TextField
              label="Private note"
              value={note}
              onChangeText={setNote}
              multiline
              multilineHeight={88}
              maxLength={LEAD_NOTE_MAX}
              hint={note.length < NOTE_NEARLY_FULL ? 'Only you see this' : `Only you see this. ${note.length} of ${LEAD_NOTE_MAX}.`}
            />
          </View>
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // The design starts the first line right under the title; the sheet leaves 8 there.
  lead: { marginTop: -8 },
  message: { marginTop: 20 },
  call: { marginTop: 20 },
  group: { marginTop: 28 },
  chips: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  footer: { gap: 8 },
  links: { alignItems: 'center' },
});
