import { Pressable, StyleSheet, Text, View } from 'react-native';
import { YES_NO } from '@buybuild/utils/listing-form/post-inputs';
import { HELD_DOC_OPTIONS, KHATA_OPTIONS, asksKhata, asksPapers, asksReraApproval } from '@buybuild/utils/listing-form/post-review';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatTrio } from '@/features/ui/StatTrio';
import { ToggleRow } from '@/features/ui/ToggleRow';
import { useColors } from '@/lib/useColors';
import { minTouch, textStyles } from '@/lib/theme';
import { DRAFT_STEPS, type DraftStep } from '../draftFlow';
import { CheckGroup, ChoiceGroup, type FieldsProps } from '../fields';
import { labelOf, labelsOf, reviewLine, reviewStats } from '../rowValues';
import { SheetRow } from '../SheetRow';
import { ProofRow } from './review/ProofRow';
import { StrengthRow } from './review/StrengthRow';
import { VisitTimes } from './review/VisitTimes';

interface ReviewStepProps extends FieldsProps {
  photoCount: number;
  onEdit: (step: DraftStep) => void;
}

type EarlierStep = Exclude<DraftStep, 'review'>;
const EARLIER = DRAFT_STEPS.filter((step): step is EarlierStep => step !== 'review');
const STEP_NAMES: Record<EarlierStep, string> = {
  basics: 'What it is',
  location: 'Where',
  details: 'Size',
  pricing: 'Price',
  photos: 'Photos and title',
  amenities: 'What comes with it',
};

/**
 * The last step under its photo: everything said so far with a way back to
 * each part, when buyers may visit, the papers the owner holds, and an owner's
 * own choices. Every question here is optional; each is asked only where the
 * listing type has it.
 */
export function ReviewStep({ draft, errors, update, photoCount, onEdit }: ReviewStepProps) {
  const c = useColors();
  const stats = reviewStats(draft);
  const hasPapers = asksPapers(draft) || asksReraApproval(draft);
  const fields = { draft, errors, update };

  return (
    <>
      {stats.length > 0 ? (
        <View style={styles.stats}>
          <StatTrio stats={stats} />
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionTitle title="Check your listing" />
        <View style={styles.recap}>
          {EARLIER.map((step) => (
            <View key={step} style={styles.recapRow}>
              <View style={styles.grow}>
                <Text style={[textStyles.body, { color: c.muted }]}>{STEP_NAMES[step]}</Text>
                <Text style={[textStyles.body, { color: c.ink }]}>{reviewLine(step, draft) || 'Nothing added'}</Text>
              </View>
              <EditLink name={STEP_NAMES[step]} onPress={() => onEdit(step)} />
            </View>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <VisitTimes {...fields} />
      </View>

      {hasPapers || draft.serverId ? (
        <View style={styles.lowerSection}>
          <SectionTitle title="Your papers" />
          {hasPapers ? (
            <Text style={[textStyles.body, styles.lead, { color: c.muted }]}>Buyers see documents and khata as your own word. We do not check them.</Text>
          ) : null}
          <View style={styles.rows}>
            {asksPapers(draft) ? (
              <SheetRow title="Documents I have" value={labelsOf(HELD_DOC_OPTIONS, draft.heldDocs)}>
                <CheckGroup legend="Documents I have" isLegendHidden options={HELD_DOC_OPTIONS} values={draft.heldDocs} onChange={(heldDocs) => update({ heldDocs })} />
              </SheetRow>
            ) : null}
            {asksKhata(draft) ? (
              <SheetRow title="Khata" value={labelOf(KHATA_OPTIONS, draft.khata)}>
                <ChoiceGroup legend="The property's khata" isLegendHidden options={KHATA_OPTIONS} value={draft.khata} onChange={(khata) => update({ khata })} />
              </SheetRow>
            ) : null}
            {/* Once the draft is saved, proof of ownership can go up for any role before posting (the website offers it later, from My listings). */}
            {draft.serverId ? <ProofRow listingId={draft.serverId} /> : null}
            {asksReraApproval(draft) ? (
              <SheetRow title="Layout approved by RERA" value={labelOf(YES_NO, draft.reraApproved)}>
                <ChoiceGroup
                  legend="Is the layout RERA approved?"
                  options={YES_NO}
                  value={draft.reraApproved}
                  onChange={(reraApproved) => update({ reraApproved })}
                  isOptional
                />
              </SheetRow>
            ) : null}
          </View>
        </View>
      ) : null}

      {draft.role === 'owner' ? (
        <View style={styles.lowerSection}>
          <SectionTitle title="Your choices" />
          <View style={styles.choices}>
            <ToggleRow
              label="Agents may contact me"
              detail="Turn off to keep your number from agents"
              isOn={!draft.noBrokerResponses}
              onChange={(isOn) => update({ noBrokerResponses: !isOn })}
              accessibilityHint="Off stops agents and builders from getting your number. Buyers see that you prefer no agents."
            />
            <ToggleRow
              label="I am listing this only on BuyNBuild"
              detail="Only our team sees this"
              isOn={draft.isExclusive}
              onChange={(isExclusive) => update({ isExclusive })}
            />
          </View>
        </View>
      ) : null}

      <View style={styles.strength}>
        <StrengthRow draft={draft} photoCount={photoCount} />
      </View>
    </>
  );
}

/** The shared `TextLink` starts its words at the left of its box; here they end at the margin. */
function EditLink({ name, onPress }: { name: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Edit ${name.toLowerCase()}`}
      style={({ pressed }) => [styles.edit, pressed && styles.pressed]}
    >
      <Text style={[textStyles.label, styles.underlined, { color: c.inkSoft }]}>Edit</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stats: { marginTop: 36 },
  section: { marginTop: 52 },
  lowerSection: { marginTop: 44 },
  lead: { marginTop: 6 },
  recap: { marginTop: 20, gap: 20 },
  recapRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 16 },
  grow: { flex: 1 },
  edit: { minWidth: minTouch, minHeight: minTouch, alignItems: 'flex-end', justifyContent: 'center' },
  underlined: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.75 },
  rows: { marginTop: 12 },
  choices: { marginTop: 8, gap: 8 },
  strength: { marginTop: 28 },
});
