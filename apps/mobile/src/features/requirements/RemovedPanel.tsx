import { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { openSitePage } from '@/features/account/legalLinks';
import { IconRow } from '@/features/estate/IconRow';
import { RedNote } from '@/features/reveals/CardParts';
import { Button } from '@/features/ui/Button';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { DeleteSheet } from './DeleteSheet';
import { asSentence } from './requirementDisplay';
import { responseCountText } from './requirementState';
import { RequirementsPage } from './RequirementsPage';
import { RequirementSummary } from './RequirementSummary';

/** One our team took down (board RequirementRemoved): why, what it said, and what can be done. */
export function RemovedPanel({ requirement }: { requirement: MyBuyerRequirement }) {
  const c = useColors();
  const [isDeleting, setDeleting] = useState(false);
  const { removedReason, note, responseCount } = requirement;
  return (
    <RequirementsPage
      title="Requirement"
      footSide={<Button label="Delete" variant="destructive" onPress={() => setDeleting(true)} />}
      foot={<Button label="Post another" onPress={() => router.replace('/requirements/form')} />}
    >
      <View style={styles.edges}>
        <RedNote
          title="Our team removed this"
          message={`${removedReason ? `${asSentence(removedReason)} ` : ''}It cannot be changed or opened again.`}
        />
        <View style={[styles.card, { backgroundColor: c.page }]}>
          <RequirementSummary requirement={requirement}>
            {note ? (
              <View style={[styles.note, { borderColor: c.line }]}>
                <Text style={[textStyles.note, { color: c.muted }]}>Your note</Text>
                <Text style={[textStyles.body, styles.struck, { color: c.ink }]}>{note}</Text>
              </View>
            ) : null}
            <Text style={[textStyles.body, { color: c.ink }]}>
              {responseCount === 0 ? 'No responses' : responseCountText(responseCount)}
            </Text>
          </RequirementSummary>
        </View>
        <SectionTitle title="What you can do" />
        <View style={[styles.rows, { backgroundColor: c.page }]}>
          <IconRow
            icon="plus"
            title="Selling a home?"
            note="Post it as a listing"
            onPress={() => router.push('/sell/property')}
          />
          <IconRow
            icon="document"
            title="What is allowed"
            note="Read our terms of use"
            onPress={() => openSitePage('/terms')}
          />
          <IconRow
            icon="help"
            title="Think we got it wrong?"
            note="Write to our team"
            onPress={() => router.push('/support/new')}
          />
        </View>
      </View>
      <DeleteSheet
        requirement={requirement}
        isVisible={isDeleting}
        onClose={() => setDeleting(false)}
        onDeleted={() => router.replace('/requirements')}
      />
    </RequirementsPage>
  );
}

const styles = StyleSheet.create({
  edges: { paddingTop: 12, paddingHorizontal: pageEdge, gap: 12 },
  card: { padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  rows: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  note: { paddingVertical: 10, gap: 4, borderTopWidth: 1, borderBottomWidth: 1 },
  struck: { textDecorationLine: 'line-through' },
});
