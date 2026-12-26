import { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { NoteCard } from '@/features/estate/NoteCard';
import { InfoRow } from '@/features/reveals/CardParts';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { MAX_OPEN_REQUIREMENTS } from './requirementForm';
import { postedOn, requirementKind } from './requirementDisplay';
import { CAP_MESSAGE, quietest } from './requirementState';
import { FORM_TITLE, RequirementsPage } from './RequirementsPage';
import { describeFailure, useUpdateRequirement } from './useRequirements';

/** Ten are open (board RequirementLimit): the ones nobody answered can be closed here, and then the form opens. */
export function LimitPanel({ all }: { all: readonly MyBuyerRequirement[] }) {
  const c = useColors();
  const update = useUpdateRequirement();
  const [closing, setClosing] = useState<string | null>(null);
  const quiet = quietest(all);

  return (
    <RequirementsPage
      title={FORM_TITLE}
      leading="close"
      foot={<Button label="My requirements" onPress={() => router.replace('/requirements')} />}
    >
      <View style={styles.edges}>
        <View style={[styles.card, { backgroundColor: c.page }]}>
          <Text style={[textStyles.headline, { color: c.ink }]} accessibilityRole="header">
            {MAX_OPEN_REQUIREMENTS} of {MAX_OPEN_REQUIREMENTS} are open
          </Text>
          <Text style={[textStyles.body, { color: c.muted }]}>{CAP_MESSAGE}</Text>
          <View
            style={styles.houses}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {Array.from({ length: MAX_OPEN_REQUIREMENTS }, (_, index) => (
              <View key={index} style={[styles.house, { backgroundColor: c.tint }]}>
                <Icon name="home" size={24} color={c.ink} />
              </View>
            ))}
          </View>
        </View>
        {quiet.length > 0 ? (
          <>
            <SectionTitle title="Oldest ones, no responses" />
            <View style={[styles.rows, { backgroundColor: c.page }]}>
              {quiet.map((requirement) => {
                const kind = requirementKind(requirement);
                return (
                  <InfoRow
                    key={requirement.id}
                    icon="home"
                    title={kind}
                    note={`${requirement.localities[0] ?? requirement.city}, posted ${postedOn(requirement.createdAt)}`}
                  >
                    <Button
                      label="Close"
                      variant="soft"
                      size="small"
                      accessibilityLabel={`Close: ${kind}`}
                      isLoading={update.isPending && closing === requirement.id}
                      disabled={update.isPending}
                      onPress={() => {
                        setClosing(requirement.id);
                        update.mutate({ id: requirement.id, patch: { status: 'closed' } });
                      }}
                    />
                  </InfoRow>
                );
              })}
            </View>
          </>
        ) : null}
        {update.error ? (
          <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
            {describeFailure(update.error, 'Could not save your changes.')}
          </Text>
        ) : null}
        <NoteCard
          icon="info"
          title="Closing keeps everything"
          message={`The responses stay with you. Opening it again counts towards the ${MAX_OPEN_REQUIREMENTS}.`}
        />
      </View>
    </RequirementsPage>
  );
}

const styles = StyleSheet.create({
  edges: { paddingTop: 12, paddingHorizontal: pageEdge, gap: 12 },
  card: { padding: 14, gap: 6, borderRadius: radius.card, borderCurve: 'continuous' },
  rows: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  houses: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // Five across.
  house: {
    flexGrow: 1,
    flexBasis: '17%',
    height: 56,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
