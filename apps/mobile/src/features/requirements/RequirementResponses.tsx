import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { TextLink } from '@/features/ui/TextLink';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { postedOn } from './requirementDisplay';
import { responseCountText, responsesNote } from './requirementState';
import { describeFailure, useRequirementResponses } from './useRequirements';

/** The answers to one requirement, open under it. Responders' numbers are never returned. */
export function RequirementResponses({ requirement, title }: { requirement: MyBuyerRequirement; title: string }) {
  const c = useColors();
  const { data, error, isPending, refetch } = useRequirementResponses(requirement.id, true);

  return (
    <View>
      <Text style={[textStyles.heading, styles.count, { color: c.ink }]} accessibilityRole="header">
        {responseCountText(data?.length ?? requirement.responseCount)}
      </Text>
      {/* Every answer can be from someone since blocked: then there is no card to draw. */}
      {data?.length === 0 ? null : (
        <View style={[styles.card, { backgroundColor: c.surface }]}>
          {isPending ? (
            <Text style={[textStyles.body, styles.state, { color: c.muted }]} accessibilityRole="progressbar">
              Loading responses
            </Text>
          ) : null}
          {error ? (
            <View>
              <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
                {describeFailure(error, 'Could not load the responses.')}
              </Text>
              <TextLink label="Try again" variant="strong" accessibilityLabel="Try loading the responses again" onPress={() => void refetch()} />
            </View>
          ) : null}
          {data?.map(({ id, responderName, responderKind, createdAt, message, listingCode }) => {
            const name = responderName ?? 'A Buy N Build member';
            return (
              <View key={id}>
                <Text style={[textStyles.labelStrong, { color: c.ink }]}>{name}</Text>
                <Text style={[textStyles.caption, styles.who, { color: c.muted }]}>
                  {responderKind === 'agent' ? 'Agent or builder' : 'Owner'} · {postedOn(createdAt)}
                </Text>
                <Text style={[textStyles.body, styles.message, { color: c.inkSoft }]}>{message}</Text>
                <View style={styles.links}>
                  {listingCode ? (
                    <TextLink
                      label="View their listing"
                      variant="strong"
                      role="link"
                      accessibilityLabel={`View listing ${listingCode}`}
                      onPress={() => router.push(`/properties/${encodeURIComponent(listingCode)}`)}
                    />
                  ) : null}
                  <ReportOrBlock
                    subject={{ kind: 'response', code: id }}
                    about={`the response from ${name}, ${postedOn(createdAt)}, to ${title}`}
                  />
                </View>
              </View>
            );
          })}
        </View>
      )}
      {data?.length ? (
        <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>{responsesNote(requirement.contactPreference)}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  count: { marginTop: 32 },
  card: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 12,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    gap: 20,
  },
  state: { marginBottom: 12 },
  who: { marginTop: 2 },
  message: { marginTop: 10 },
  links: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 28 },
  note: { marginTop: 16 },
});
