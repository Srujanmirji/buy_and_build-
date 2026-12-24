import { StyleSheet, Text, View } from 'react-native';
import type { AgentApplicationStatus } from '@buybuild/contracts/types';
import { openSitePage, OPENS_IN_BROWSER } from '@/features/account/legalLinks';
import { Button } from '@/features/ui/Button';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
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
    <View accessibilityRole="summary">
      <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
        {state.title}
      </Text>
      <Text style={[textStyles.body, styles.line, { color: c.muted }]}>
        <Text style={[textStyles.labelStrong, { color: state.tone === 'error' ? c.danger : c.ink }]}>{state.pill}</Text>
        {` · ${application.referenceNumber}`}
      </Text>
      <Text style={[textStyles.body, styles.copy, { color: c.inkSoft }]}>{state.copy}</Text>
      {application.reviewerFeedback ? (
        <View style={styles.note}>
          <Text style={[textStyles.labelStrong, { color: c.ink }]}>Note from our team</Text>
          <Text style={[textStyles.body, { color: c.inkSoft }]}>{application.reviewerFeedback}</Text>
        </View>
      ) : null}
      {action ? (
        <View style={styles.action}>
          <Button
            label={action.label}
            variant="secondary"
            onPress={() => openSitePage(action.path)}
            accessibilityHint={OPENS_IN_BROWSER}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { marginTop: 2 },
  copy: { marginTop: 8 },
  note: { marginTop: 12, gap: 2 },
  action: { marginTop: 20 },
});
