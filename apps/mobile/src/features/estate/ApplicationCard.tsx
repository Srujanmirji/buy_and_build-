import { StyleSheet, Text, View } from 'react-native';
import type { AgentApplicationStatus } from '@buybuild/contracts/types';
import { openSitePage, OPENS_IN_BROWSER } from '@/features/account/legalLinks';
import { applicationState } from '@/features/professional/applicationState';
import type { useMyAgentApplication } from '@/features/professional/useMyAgentApplication';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { Loaded } from './SellLoaded';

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
    <View accessibilityRole="summary">
      {isTitleShown ? (
        <Text
          style={[textStyles.heading, styles.title, { color: c.ink }]}
          accessibilityRole="header"
        >
          {state.title}
        </Text>
      ) : null}
      <View style={styles.head}>
        <Text style={[textStyles.bodySmall, styles.name, { color: c.ink }]}>
          {`Your application, ${application.referenceNumber}`}
        </Text>
        <View>
          <Badge label={state.pill} tone={state.tone === 'error' ? 'danger' : undefined} />
        </View>
      </View>
      <Text style={[textStyles.body, styles.copy, { color: c.ink }]}>{state.copy}</Text>
      {application.reviewerFeedback ? (
        <View style={[styles.note, { backgroundColor: c.propertiesPale }]}>
          <Text style={[textStyles.noteStrong, { color: c.ink }]}>Note from our team</Text>
          <Text style={[textStyles.body, { color: c.ink }]} selectable>
            {application.reviewerFeedback}
          </Text>
        </View>
      ) : null}
      {action ? (
        <View style={styles.action}>
          <Button
            label={action.label}
            icon="external"
            variant="secondary"
            onPress={() => openSitePage(action.path)}
            accessibilityHint={OPENS_IN_BROWSER}
          />
          <Text
            style={[textStyles.note, styles.browser, { color: c.muted }]}
            // The button's hint already says it.
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            {OPENS_IN_BROWSER}
          </Text>
        </View>
      ) : null}
    </View>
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
  title: { marginBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { flex: 1 },
  copy: { marginTop: 12 },
  note: {
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 2,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  action: { marginTop: 14 },
  browser: { marginTop: 8, textAlign: 'center' },
  section: { paddingTop: 52, paddingHorizontal: pageEdge },
});
