import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import type { BuyerRequirementForSeller } from '@buybuild/contracts/types';
import { formatPhone } from '@buybuild/utils/formatters';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { Button } from '@/features/ui/Button';
import { FactRows } from '@/features/ui/FactRows';
import { Icon } from '@/features/ui/Icon';
import { useColors } from '@/lib/useColors';
import { displayMaxScale, textStyles } from '@/lib/theme';
import { budgetText, postedOn, requirementLine, requirementRows, requirementTitle } from './requirementDisplay';
import { answeredLine } from './requirementState';
import { RespondSheet } from './RespondSheet';

interface Props {
  requirement: BuyerRequirementForSeller;
  /** The first on the board is drawn large. */
  isFirst: boolean;
  onResponded: (id: string, buyerPhone: string | null) => void;
  onStale: (message: string) => void;
}

/** The budget is the headline, so it is not said again. */
const LINE = ['Localities', 'Bedrooms', 'Area', 'Furnishing', 'Possession'];

/**
 * Someone else's requirement, for a lister. The buyer's number appears only
 * when the API returned it: after this lister responded, and only if the buyer
 * chose to share it. It lives in component state, never in a log or a link.
 */
export function BoardCard({ requirement, isFirst, onResponded, onStale }: Props) {
  const c = useColors();
  const [isResponding, setIsResponding] = useState(false);
  const title = requirementTitle(requirement);
  const isRent = requirement.intent === 'rent';
  const { budgetMinPaise: min, budgetMaxPaise: max } = requirement;
  const budget = budgetText(min, max, false);
  const facts = requirementRows(requirement).filter((row) => row.label !== 'Budget');
  const line = requirementLine(requirement, LINE);

  const note = requirement.note ? (
    <Text style={[textStyles.body, isFirst ? styles.firstNote : styles.note, { color: c.inkSoft }]}>“{requirement.note}”</Text>
  ) : null;

  return (
    <View>
      <Text style={[textStyles.caption, { color: c.muted }]}>Posted {postedOn(requirement.createdAt)}</Text>
      <View style={styles.price} accessible>
        <Text
          style={[isFirst ? textStyles.display : textStyles.title, styles.shrink, { color: c.ink }]}
          maxFontSizeMultiplier={isFirst ? displayMaxScale : undefined}
        >
          {budget ?? 'Any budget'}
        </Text>
        {budget && isRent ? <Text style={[textStyles.heading, { color: c.inkSoft }]}>a month</Text> : null}
      </View>
      <Text
        style={[isFirst ? textStyles.heading : textStyles.headingLight, isFirst ? styles.firstTitle : styles.title, { color: c.ink }]}
        accessibilityRole="header"
      >
        {title}
      </Text>

      {isFirst && facts.length > 0 ? (
        <View style={styles.facts}>
          <FactRows facts={facts} />
        </View>
      ) : null}
      {!isFirst && line ? <Text style={[textStyles.body, styles.line, { color: c.muted }]}>{line}</Text> : null}
      {isFirst ? note : null}

      <View style={isFirst ? styles.firstAction : styles.action}>
        {requirement.hasResponded ? (
          <View style={styles.answered}>
            <View style={styles.answeredLine} accessible>
              <Icon name="check" size={24} color={c.ink} />
              <Text style={[textStyles.body, styles.shrink, { color: c.ink }]}>{answeredLine(requirement.buyerPhone)}</Text>
            </View>
            {requirement.buyerPhone ? (
              <Button
                label={`Call ${formatPhone(requirement.buyerPhone)}`}
                icon="phone"
                size="small"
                variant="secondary"
                accessibilityHint={title}
                onPress={() => void Linking.openURL(`tel:${requirement.buyerPhone}`)}
              />
            ) : null}
          </View>
        ) : (
          <Button
            label="Respond"
            variant={isFirst ? 'primary' : 'secondary'}
            size={isFirst ? 'regular' : 'small'}
            accessibilityHint={title}
            onPress={() => setIsResponding(true)}
          />
        )}
      </View>

      {/* Not drawn on a smaller post, so it goes under the drawn part. */}
      {isFirst ? null : note}

      <View style={styles.report}>
        <ReportOrBlock
          subject={{ kind: 'requirement', code: requirement.id }}
          about={`the post, ${title}, posted ${postedOn(requirement.createdAt)}`}
        />
      </View>

      {isResponding ? (
        <RespondSheet
          requirementId={requirement.id}
          title={[title, budgetText(min, max, isRent)].filter(Boolean).join(', ')}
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
  price: { marginTop: 4, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  shrink: { flexShrink: 1 },
  firstTitle: { marginTop: 6 },
  title: { marginTop: 4 },
  facts: { marginTop: 24 },
  line: { marginTop: 2 },
  firstNote: { marginTop: 20 },
  note: { marginTop: 8 },
  firstAction: { marginTop: 24 },
  action: { marginTop: 16 },
  answered: { gap: 12 },
  answeredLine: { flexDirection: 'row', gap: 8 },
  report: { marginTop: 4 },
});
