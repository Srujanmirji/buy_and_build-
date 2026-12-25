import { useState } from 'react';
import { AccessibilityInfo, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import type { LeadStatus, ReceivedContactReveal } from '@buybuild/contracts/types';
import { LEAD_NOTE_MAX, LEAD_STATUSES, shortTitle } from '@/features/estate/myListings';
import { useBlockedGate } from '@/features/account/BlockedSheet';
import { Button } from '@/features/ui/Button';
import { Sheet, ShowInSheet } from '@/features/ui/Sheet';
import { TextField } from '@/features/ui/TextField';
import { TextLink } from '@/features/ui/TextLink';
import { useColors } from '@/lib/useColors';
import { useKeyboardCover } from '@/lib/useKeyboardInset';
import { fonts, minTouch, pageEdge, radius, textStyles } from '@/lib/theme';
import { BlockSheet } from './BlockSheet';
import { formatPhone, isLeadEdited, leadSubjectLine } from './contactState';
import { ReportFields, useReportForm } from './ReportForm';
import { useSetLeadStatus } from './useReveals';

export interface LeadSheetProps {
  lead: ReceivedContactReveal;
  onClose: () => void;
}

/** The note's length is worth saying only once it is close to the most the API takes. */
const NOTE_NEARLY_FULL = LEAD_NOTE_MAX - 50;

/** Takes a screen reader to the report form as it appears; the link that opened it has gone. */
const focusOnMount = (node: View | null) => {
  if (node) AccessibilityInfo.sendAccessibilityEvent(node, 'focus');
};

/**
 * One lead: the buyer's number and Call, an enquiry's message in full, where the
 * owner is with it, and a private note the buyer never sees. Mounted per lead,
 * so the draft starts from what the server last said.
 *
 * "Block this buyer" (App Review 1.2) opens the block sheet over this one; once
 * blocked the lead leaves Leads, so this closes too. "Report" adds the form under
 * the lead, and the pinned button then sends the report: a pinned Save there
 * would close the sheet and lose it. Sending also saves a changed status or
 * note, and once the report is sent Save comes back, so neither is lost.
 */
export function LeadSheet({ lead, onClose }: LeadSheetProps) {
  const c = useColors();
  const save = useSetLeadStatus();
  const gate = useBlockedGate(onClose);
  const report = useReportForm({ kind: 'lead', code: lead.id });
  // While typing, only the main button stays under the field: the links would leave it no room.
  const isTyping = useKeyboardCover(false) > 0;
  const [isReporting, setReporting] = useState(false);
  const [isBlocking, setBlocking] = useState(false);
  const [status, setStatus] = useState<LeadStatus>(lead.status);
  const [note, setNote] = useState(lead.note ?? '');
  const who = lead.buyerName ?? 'this buyer';
  const phone = formatPhone(lead.buyerPhone);
  const dial = () => void Linking.openURL(`tel:${lead.buyerPhone}`);

  const request = { revealId: lead.id, request: { status, note: note.trim() } };
  const submit = () => {
    if (!gate.stop()) save.mutate(request, { onSuccess: onClose });
  };
  // Without closing: the sheet stays for the report's thanks.
  const sendReport = () => {
    if (isLeadEdited(lead, status, note)) save.mutate(request);
    report.send();
  };

  const links = isTyping ? null : (
    <View style={styles.links}>
      <TextLink label="Block this buyer" variant="low" onPress={() => setBlocking(true)} />
      {isReporting ? (
        <TextLink label="Hide report" onPress={() => setReporting(false)} />
      ) : (
        <TextLink
          label="Report"
          accessibilityLabel="Report this buyer"
          variant="low"
          onPress={() => setReporting(true)}
        />
      )}
    </View>
  );

  const saveError = save.error ? (
    <Text style={[textStyles.note, { color: c.danger }]} accessibilityRole="alert">
      {save.error.message}
    </Text>
  ) : null;

  const saveFooter = (
    <View style={styles.footer}>
      {saveError}
      <Button label="Save" onPress={submit} isLoading={save.isPending} />
      {/* While reporting the links are drawn above the form. */}
      {isReporting ? null : links}
    </View>
  );

  const sendFooter = (
    <View style={[styles.send, { backgroundColor: c.propertiesPale }]}>
      {saveError}
      <Button
        label="Send report"
        onPress={sendReport}
        disabled={report.reason === null}
        isLoading={report.isSending}
      />
    </View>
  );

  return (
    <Sheet
      isVisible
      title={lead.buyerName ?? 'Name not given'}
      onClose={onClose}
      footer={isReporting && !report.isClosed ? sendFooter : saveFooter}
    >
      <View style={[styles.lead, isReporting && styles.reportingLead]}>
        <View style={styles.number}>
          <Text
            style={[isReporting ? textStyles.titleSmall : textStyles.title, { color: c.ink }]}
            selectable
          >
            {phone}
          </Text>
          {isReporting ? (
            <Button
              label="Call"
              icon="phone"
              size="pill"
              variant="secondary"
              accessibilityLabel={`Call ${who}`}
              onPress={dial}
            />
          ) : null}
        </View>
        <Text style={[textStyles.bodySmall, { color: c.muted }]}>
          {leadSubjectLine({ ...lead, subjectName: shortTitle(lead.subjectName) })}
        </Text>
        {lead.kind === 'enquiry' && lead.message ? (
          <View style={[styles.message, { backgroundColor: c.propertiesPale }]}>
            <Text style={[textStyles.body, styles.quote, { color: c.ink }]} selectable>
              “{lead.message}”
            </Text>
          </View>
        ) : null}
        {isReporting ? null : (
          <View style={styles.call}>
            <Button label={`Call ${who}`} icon="phone" variant="secondary" onPress={dial} />
          </View>
        )}

        <Text
          style={[textStyles.heading, styles.group, { color: c.ink }]}
          accessibilityRole="header"
        >
          Status
        </Text>
        <StatusChips selected={status} onSelect={setStatus} />

        <View style={styles.group}>
          <TextField
            label="Private note"
            value={note}
            onChangeText={setNote}
            multiline
            multilineHeight={78}
            maxLength={LEAD_NOTE_MAX}
            hint={
              note.length < NOTE_NEARLY_FULL
                ? 'Only you see this'
                : `Only you see this. ${note.length} of ${LEAD_NOTE_MAX}.`
            }
          />
        </View>
      </View>

      {isReporting ? (
        // It opens under the status and note, so the sheet scrolls to it.
        <ShowInSheet>
          {links}
          <View style={[styles.report, { backgroundColor: c.propertiesPale }]}>
            <View
              ref={focusOnMount}
              accessible
              accessibilityRole="header"
              accessibilityLabel="Report form"
              style={styles.formStart}
            />
            <ReportFields form={report} onLeave={onClose} />
          </View>
        </ShowInSheet>
      ) : null}
      {gate.sheet}
      <BlockSheet
        isVisible={isBlocking}
        kind="lead"
        request={{ from: 'lead', ref: lead.id }}
        whom={who}
        onClose={(outcome) => {
          setBlocking(false);
          if (outcome === 'blocked') onClose();
        }}
      />
    </Sheet>
  );
}

/** Four chips that share the row, unlike a filter's. */
function StatusChips({
  selected,
  onSelect,
}: {
  selected: LeadStatus;
  onSelect: (status: LeadStatus) => void;
}) {
  const c = useColors();
  return (
    <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Status">
      {LEAD_STATUSES.map((entry) => {
        const isSelected = entry.id === selected;
        return (
          <Pressable
            key={entry.id}
            onPress={() => onSelect(entry.id)}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected }}
            style={({ pressed }) => [
              styles.chip,
              {
                backgroundColor: isSelected ? c.ink : c.page,
                borderColor: isSelected ? c.ink : c.controlLine,
              },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[textStyles.labelSmall, { color: isSelected ? c.onInk : c.ink }]}>
              {entry.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // The design starts the number right under the title, 10 under it beside the report's Call; the sheet leaves 12.
  lead: { marginTop: -12 },
  reportingLead: { marginTop: -2 },
  quote: { fontFamily: fonts.medium },
  formStart: { height: 1 },
  number: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  message: {
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderTopLeftRadius: 4,
    borderTopRightRadius: radius.control,
    borderBottomLeftRadius: radius.control,
    borderBottomRightRadius: radius.control,
  },
  call: { marginTop: 12 },
  group: { marginTop: 18 },
  chips: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexGrow: 1,
    minHeight: minTouch,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { gap: 8 },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 24 },
  // Both reach the sheet's sides, so the form and its button read as one panel.
  report: { marginTop: 4, marginHorizontal: -pageEdge, marginBottom: -4, padding: pageEdge },
  send: {
    gap: 8,
    marginHorizontal: -pageEdge,
    marginTop: -12,
    paddingHorizontal: pageEdge,
    paddingVertical: 12,
  },
  pressed: { transform: [{ scale: 0.97 }] },
});
