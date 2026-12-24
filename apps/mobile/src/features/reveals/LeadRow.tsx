import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ReceivedContactReveal } from '@buybuild/contracts/types';
import { leadStatusLabel, shortTitle } from '@/features/estate/myListings';
import { Button } from '@/features/ui/Button';
import { postedAgo } from '@/lib/dates';
import { useColors } from '@/lib/useColors';
import { minTouch, textStyles } from '@/lib/theme';
import { leadSubjectLine } from './contactState';

/** The Call pill's width at the normal text size, until it is measured. */
const CALL_WIDTH = 89;
const CALL_GAP = 16;

export interface LeadRowProps {
  lead: ReceivedContactReveal;
  /** Leads opens the lead's sheet; the Sell tab shows Call only. */
  onOpen?: () => void;
}

/**
 * A buyer who revealed the owner's number or sent a written enquiry. Either way
 * they agreed that the owner sees their name and number, so Call dials them.
 *
 * An enquiry's message is previewed only where the row opens its sheet: the
 * rest of a message cut short must be readable somewhere. There, a lead nobody
 * has called yet is also set larger.
 */
export function LeadRow({ lead, onOpen }: LeadRowProps) {
  const c = useColors();
  const [callWidth, setCallWidth] = useState(CALL_WIDTH);
  const name = lead.buyerName ?? 'Name not given';
  const when = postedAgo(lead.revealedAt, new Date());
  const status = leadStatusLabel(lead.status);
  const isNew = lead.status === 'new';
  const isLarge = isNew && onOpen !== undefined;
  // Only the message, under the button, may use the full width.
  const besideCall = { paddingRight: callWidth + CALL_GAP };

  const words = (
    <>
      <Text style={[isLarge ? textStyles.title : textStyles.heading, besideCall, { color: c.ink }]}>{name}</Text>
      <Text style={[textStyles.body, isLarge ? styles.largeSubject : styles.line, besideCall, { color: c.muted }]}>
        {shortTitle(lead.subjectName) || lead.subjectCode}
      </Text>
      <Text style={[textStyles.body, styles.line, besideCall, { color: c.muted }]}>
        {isNew ? <Text style={[textStyles.labelStrong, { color: c.ink }]}>{status}</Text> : status}
        {when ? ` · ${when}` : ''}
      </Text>
      {onOpen && lead.kind === 'enquiry' && lead.message ? (
        <Text
          style={[textStyles.body, isLarge ? styles.largeMessage : styles.message, { color: isLarge ? c.ink : c.inkSoft }]}
          numberOfLines={2}
        >
          “{lead.message}”
        </Text>
      ) : null}
    </>
  );

  return (
    <View>
      {onOpen ? (
        <Pressable
          onPress={onOpen}
          accessibilityRole="button"
          accessibilityLabel={[name, leadSubjectLine(lead), status, when].filter(Boolean).join(', ')}
          accessibilityHint={lead.kind === 'enquiry' ? 'Opens their message, status and note' : 'Opens status and note'}
          style={({ pressed }) => [styles.open, pressed && styles.pressed]}
        >
          {words}
        </Pressable>
      ) : (
        <View style={styles.open} accessible>
          {words}
        </View>
      )}
      <View style={styles.call} onLayout={(event) => setCallWidth(event.nativeEvent.layout.width)}>
        <Button
          label="Call"
          icon="phone"
          size="pill"
          variant="secondary"
          accessibilityLabel={`Call ${lead.buyerName ?? 'this buyer'}`}
          onPress={() => void Linking.openURL(`tel:${lead.buyerPhone}`)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  open: { minHeight: minTouch },
  line: { marginTop: 2 },
  largeSubject: { marginTop: 4 },
  message: { marginTop: 6 },
  largeMessage: { marginTop: 12 },
  // The row's sibling, not its child, so a screen reader can reach it.
  call: { position: 'absolute', top: 0, right: 0 },
  pressed: { opacity: 0.75 },
});
