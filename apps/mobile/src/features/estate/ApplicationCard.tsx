import { StyleSheet, Text, View } from 'react-native';
import type { AgentApplicationStatus } from '@buybuild/contracts/types';
import { openSitePage, OPENS_IN_BROWSER } from '@/features/account/legalLinks';
import { applicationState, type ApplicationTone } from '@/features/professional/applicationState';
import type { useMyAgentApplication } from '@/features/professional/useMyAgentApplication';
import { Badge, type BadgeProps } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { formatShortDate } from '@/lib/dates';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { Block } from './post/parts';
import { Loaded } from './SellLoaded';

const TONES: Record<ApplicationTone, BadgeProps['tone']> = {
  neutral: 'neutral',
  progress: 'tint',
  success: 'good',
  warning: 'wait',
  error: 'danger',
};

/**
 * Where the account's agent or builder application stands, in the website's
 * words. The form itself is on the website, so the steps that need it open
 * there. A reviewer's note is shown as written.
 */
export function ApplicationCard({
  application,
  isTitleShown = false,
}: {
  application: AgentApplicationStatus;
  /** Off where the page's header already says the state. */
  isTitleShown?: boolean;
}) {
  const c = useColors();
  const state = applicationState(application);
  const { action } = state;

  return (
    <Block>
      <View style={styles.head} accessibilityRole="summary">
        <View style={styles.name}>
          <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
            {isTitleShown ? state.title : 'Your application'}
          </Text>
          <Text style={[textStyles.caption, { color: c.muted }]}>
            {[
              application.referenceNumber,
              application.submittedAt ? `sent on ${formatShortDate(application.submittedAt)}` : '',
            ]
              .filter(Boolean)
              .join(', ')}
          </Text>
        </View>
        <Badge label={state.pill} tone={TONES[state.tone]} />
      </View>
      <Text style={[textStyles.bodySmall, { color: c.ink }]}>{state.copy}</Text>
      {application.reviewerFeedback ? (
        <View style={[styles.note, { backgroundColor: c.tint }]}>
          <Text style={[textStyles.captionStrong, { color: c.ink }]}>Note from our team</Text>
          <Text style={[textStyles.bodySmall, { color: c.ink }]} selectable>
            {application.reviewerFeedback}
          </Text>
        </View>
      ) : null}
      {action ? (
        <View style={styles.action}>
          <Button
            label={action.label}
            onPress={() => openSitePage(action.path)}
            accessibilityHint={OPENS_IN_BROWSER}
          />
          <Text
            style={[textStyles.caption, styles.browser, { color: c.muted }]}
            // The button's hint already says it.
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            {OPENS_IN_BROWSER}
          </Text>
        </View>
      ) : null}
    </Block>
  );
}

/** The application as a section of its own, where the page is not about it. Nothing if there is none. */
export function YourApplication({ query }: { query: ReturnType<typeof useMyAgentApplication> }) {
  if (!query.data && !query.error) return null;
  return (
    <View style={styles.section}>
      <SectionTitle title="Your application" />
      <Loaded query={query} what="application" skeletons={1}>
        {query.data ? <ApplicationCard application={query.data} isTitleShown /> : null}
      </Loaded>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 12 },
  name: { flex: 1, minWidth: 160 },
  note: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 4,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  action: { gap: 8 },
  browser: { textAlign: 'center' },
  section: { marginTop: 8 },
});
