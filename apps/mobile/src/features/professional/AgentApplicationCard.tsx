import { StyleSheet, Text, View } from 'react-native';
import type { AgentApplicationStatus } from '@buybuild/contracts/types';
import { openSitePage, OPENS_IN_BROWSER } from '@/features/account/legalLinks';
import { Button } from '@/features/ui/Button';
import { StatusPill } from '@/features/ui/StatusPill';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { applicationState } from './applicationState';

/**
 * Where the account's agent or builder application stands, in the website's
 * words, on the Sell tab. The application form itself is on the website, so
 * the steps that need it open there. A reviewer's note is shown as written.
 */
export function AgentApplicationCard({ application }: { application: AgentApplicationStatus }) {
  const c = useColors();
  const state = applicationState(application);
  const { action } = state;

  return (
    <View style={[styles.card, { borderColor: c.border, backgroundColor: c.surface }]} accessibilityRole="summary">
      <View style={styles.head}>
        <Text style={[textStyles.footnote, styles.reference, { color: c.muted }]}>{application.referenceNumber}</Text>
        <StatusPill label={state.pill} tone={state.tone} />
      </View>
      <Text style={[textStyles.headline, { color: c.ink }]} accessibilityRole="header">
        {state.title}
      </Text>
      <Text style={[textStyles.subheadline, { color: c.muted }]}>{state.copy}</Text>
      {application.reviewerFeedback ? (
        <View style={[styles.note, { backgroundColor: c.warningPale }]}>
          <Text style={[textStyles.footnote, { color: c.warning }]}>Note from our team</Text>
          <Text style={[textStyles.subheadline, { color: c.ink }]}>{application.reviewerFeedback}</Text>
        </View>
      ) : null}
      {action ? (
        <Button
          label={action.label}
          variant="secondary"
          onPress={() => openSitePage(action.path)}
          accessibilityHint={OPENS_IN_BROWSER}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.card },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  reference: { flexShrink: 1 },
  note: { gap: 4, padding: 12, borderRadius: radius.control },
});
