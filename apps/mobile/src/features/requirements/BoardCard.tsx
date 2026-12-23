import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import type { BuyerRequirementForSeller } from '@buybuild/contracts/types';
import { formatPhone } from '@buybuild/utils/formatters';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { Button } from '@/features/ui/Button';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { postedOn, requirementTitle } from './requirementDisplay';
import { answeredLine } from './requirementState';
import { RequirementFacts } from './RequirementFacts';
import { RespondSheet } from './RespondSheet';

interface Props {
  requirement: BuyerRequirementForSeller;
  onResponded: (id: string, buyerPhone: string | null) => void;
  onStale: (message: string) => void;
}

/**
 * Someone else's requirement, for a lister. The buyer's number appears only
 * when the API returned it: after this lister responded, and only if the buyer
 * chose to share it. It lives in component state, never in a log or a link.
 */
export function BoardCard({ requirement, onResponded, onStale }: Props) {
  const c = useColors();
  const [isResponding, setIsResponding] = useState(false);
  const title = requirementTitle(requirement);

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
      <Text style={[textStyles.headline, { color: c.ink }]} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[textStyles.footnote, { color: c.muted }]}>Posted {postedOn(requirement.createdAt)}</Text>
      <RequirementFacts facts={requirement} />

      {requirement.hasResponded ? (
        <View style={styles.answered} accessibilityRole="summary">
          <Text style={[textStyles.subheadline, { color: c.ink }]}>{answeredLine(requirement.buyerPhone)}</Text>
          {requirement.buyerPhone ? (
            <Button
              label={`Call ${formatPhone(requirement.buyerPhone)}`}
              variant="secondary"
              accessibilityHint={title}
              onPress={() => void Linking.openURL(`tel:${requirement.buyerPhone}`)}
            />
          ) : null}
        </View>
      ) : (
        <Button label="Respond" accessibilityHint={title} onPress={() => setIsResponding(true)} />
      )}

      <ReportOrBlock
        subject={{ kind: 'requirement', code: requirement.id }}
        about={`the post, ${title}, posted ${postedOn(requirement.createdAt)}`}
      />

      {isResponding ? (
        <RespondSheet
          requirementId={requirement.id}
          title={title}
          onClose={() => setIsResponding(false)}
          onResponded={(result) => {
            setIsResponding(false);
            onResponded(requirement.id, result.buyerPhone);
          }}
          onStale={(message) => {
            setIsResponding(false);
            onStale(message);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous', padding: 16, gap: 10 },
  answered: { gap: 8 },
});
