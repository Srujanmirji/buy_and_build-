import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ReceivedContactReveal } from '@buybuild/contracts/types';
import { leadStatusLabel } from '@/features/estate/myListings';
import { Icon } from '@/features/ui/Icon';
import { StatusPill, type StatusTone } from '@/features/ui/StatusPill';
import { postedAgo } from '@/lib/dates';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { formatPhone, leadSubjectLine } from './contactState';

const STATUS_TONE: Record<ReceivedContactReveal['status'], StatusTone> = {
  new: 'progress',
  called: 'neutral',
  visit_planned: 'success',
  closed: 'neutral',
};

export interface LeadRowProps {
  lead: ReceivedContactReveal;
  /** Leads (11) opens the lead's sheet; the Sell hub (9) shows Call only. */
  onOpen?: () => void;
}

/**
 * A buyer who revealed the owner's number or sent a written enquiry (screens 9
 * and 11). Either way they agreed that the owner sees their name and number,
 * so both are shown and Call dials them.
 *
 * An enquiry's message is previewed only where the row opens its sheet: the
 * HIG asks not to truncate text in a scrolling list unless the rest can be read
 * in another view.
 */
export function LeadRow({ lead, onOpen }: LeadRowProps) {
  const c = useColors();
  const name = lead.buyerName ?? 'Name not given';
  const when = postedAgo(lead.revealedAt, new Date());
  const status = leadStatusLabel(lead.status);
  const about = leadSubjectLine(lead);
  const isEnquiry = lead.kind === 'enquiry';

  const words = (
    <View style={styles.words}>
      <Text style={[textStyles.headline, { color: lead.buyerName ? c.ink : c.muted }]}>{name}</Text>
      <Text style={[textStyles.subheadline, { color: c.ink }]} selectable>
        {formatPhone(lead.buyerPhone)}
      </Text>
      <Text style={[textStyles.footnote, { color: c.muted }]} numberOfLines={2}>
        {[about, when].filter(Boolean).join(' · ')}
      </Text>
      {isEnquiry && lead.message && onOpen ? (
        <Text style={[textStyles.subheadline, { color: c.ink }]} numberOfLines={2}>
          “{lead.message}”
        </Text>
      ) : null}
      <View style={styles.pill}>
        <StatusPill label={status} tone={STATUS_TONE[lead.status]} />
        {isEnquiry ? <StatusPill label="Enquiry" tone="neutral" /> : null}
      </View>
    </View>
  );

  return (
    <View style={[styles.row, { borderColor: c.border, backgroundColor: c.surface }]}>
      {onOpen ? (
        <Pressable
          onPress={onOpen}
          accessibilityRole="button"
          accessibilityLabel={`${name}, ${about}, ${status}`}
          accessibilityHint={isEnquiry ? 'Opens their message, status and note' : 'Opens status and note'}
          style={styles.open}
        >
          {words}
        </Pressable>
      ) : (
        <View style={styles.open}>{words}</View>
      )}
      <Pressable
        onPress={() => void Linking.openURL(`tel:${lead.buyerPhone}`)}
        accessibilityRole="button"
        accessibilityLabel={`Call ${lead.buyerName ?? 'this buyer'}`}
        style={({ pressed }) => [styles.call, { backgroundColor: c.raised }, pressed && styles.pressed]}
      >
        <Icon name="phone" size={18} color={c.actionText} />
        <Text style={[textStyles.headline, { color: c.actionText }]}>Call</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  open: { flex: 1 },
  words: { gap: 3 },
  pill: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  call: {
    minHeight: minTouch,
    minWidth: minTouch,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.pill,
  },
  pressed: { opacity: 0.75 },
});
