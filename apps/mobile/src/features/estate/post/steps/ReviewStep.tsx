import { StyleSheet, Text, View } from 'react-native';
import { YES_NO } from '@buybuild/utils/listing-form/post-inputs';
import { listingStrength } from '@buybuild/utils/listing-form/post-preview';
import { postSteps } from '@buybuild/utils/listing-form/post-property';
import { HELD_DOC_OPTIONS, KHATA_OPTIONS, asksKhata, asksPapers, asksReraApproval } from '@buybuild/utils/listing-form/post-review';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { ToggleRow } from '@/features/ui/ToggleRow';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import type { DraftStep } from '../draftFlow';
import { CheckGroup, ChoiceGroup, type FieldsProps } from '../fields';
import { Block, RowCard, ToggleCard } from '../parts';
import type { QueuedPhoto } from '../photoQueue';
import { labelOf, labelsOf } from '../rowValues';
import { SheetRow } from '../SheetRow';
import { ProofRow } from './review/ProofRow';
import { Recap } from './review/Recap';
import { ReviewHero } from './review/ReviewHero';
import { StrengthCard } from './review/StrengthCard';
import { VisitTimes } from './review/VisitTimes';

/** How far the listing's card reaches up into the header; the wizard leaves it that much tint. */
export const REVIEW_LIFT = 150;

interface ReviewStepProps extends FieldsProps {
  /** The draft's photos, cover first, and the token that shows them. */
  photos: readonly QueuedPhoto[];
  token: string | null;
  onEdit: (step: DraftStep) => void;
  onClose: () => void;
}

/**
 * The last step: the listing as buyers will see it, everything said so far with
 * a way back to each part, when they may visit, the papers the owner holds, and
 * an owner's own choices. Every question here is optional; each is asked only
 * where the listing type has it.
 */
export function ReviewStep({ draft, errors, update, photos, token, onEdit, onClose }: ReviewStepProps) {
  const uploaded = photos.filter((photo) => photo.status === 'uploaded').length;
  const { percent, tips } = listingStrength(draft, uploaded);
  const fields = { draft, errors, update };

  return (
    <>
      <View style={styles.top}>
        <ReviewHero draft={draft} photos={photos} token={token} />
        <StrengthCard percent={percent}>
          <Tips lines={tips.length > 0 ? tips : ['Complete. Buyers have everything they need to decide.']} />
        </StrengthCard>
      </View>
      <View style={styles.sections}>
        <Recap draft={draft} onEdit={onEdit} />
        <VisitTimes {...fields} />
        <Papers {...fields} onClose={onClose} />
        {draft.role === 'owner' ? <Choices {...fields} /> : null}
      </View>
    </>
  );
}

function Tips({ lines }: { lines: readonly string[] }) {
  const c = useColors();
  return (
    <View style={styles.tips}>
      {lines.map((line) => (
        <Text key={line} style={[textStyles.bodySmall, { color: c.muted }]}>
          {line}
        </Text>
      ))}
    </View>
  );
}

function Papers({ draft, update, onClose }: FieldsProps & { onClose: () => void }) {
  const c = useColors();
  const hasPapers = asksPapers(draft) || asksReraApproval(draft);
  if (!hasPapers && !draft.serverId) return null;
  return (
    <View style={styles.papers}>
      <View style={styles.tips}>
        <SectionTitle title="Your papers" variant="heading" />
        {hasPapers ? (
          <Text style={[textStyles.bodySmall, { color: c.muted }]}>Buyers see documents and khata as your own word. We do not check them.</Text>
        ) : null}
      </View>
      <RowCard>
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
        {draft.serverId ? <ProofRow listingId={draft.serverId} steps={postSteps(draft).length} onLeave={onClose} /> : null}
        {asksReraApproval(draft) ? (
          <SheetRow title="Layout approved by RERA" value={labelOf(YES_NO, draft.reraApproved)}>
            <ChoiceGroup legend="Is the layout RERA approved?" options={YES_NO} value={draft.reraApproved} onChange={(reraApproved) => update({ reraApproved })} isOptional />
          </SheetRow>
        ) : null}
      </RowCard>
    </View>
  );
}

function Choices({ draft, update }: FieldsProps) {
  return (
    <Block title="Your choices">
      <ToggleCard>
        <ToggleRow
          label="Agents and builders may contact me"
          detail="Turn off to stop them getting your number. Buyers see that you prefer no agents."
          isOn={!draft.noBrokerResponses}
          onChange={(isOn) => update({ noBrokerResponses: !isOn })}
        />
        <ToggleRow label="I am listing this only on BuyNBuild" detail="Only our team sees this" isOn={draft.isExclusive} onChange={(isExclusive) => update({ isExclusive })} />
      </ToggleCard>
    </Block>
  );
}

const styles = StyleSheet.create({
  top: { marginTop: -REVIEW_LIFT, gap: 14 },
  sections: { marginTop: 36, gap: 36 },
  papers: { gap: 12 },
  tips: { gap: 4 },
});
