import { View } from 'react-native';
import { YES_NO } from '@buybuild/utils/listing-form/post-inputs';
import { postedHealth } from '@buybuild/utils/listing-form/post-health';
import { listingStrength } from '@buybuild/utils/listing-form/post-preview';
import { postSteps } from '@buybuild/utils/listing-form/post-property';
import {
  HELD_DOC_OPTIONS,
  KHATA_OPTIONS,
  asksKhata,
  asksPapers,
  asksReraApproval,
} from '@buybuild/utils/listing-form/post-review';
import { ToggleRow } from '@/features/ui/ToggleRow';
import type { DraftStep } from '../draftFlow';
import { CheckGroup, ChoiceGroup, Note, type FieldsProps } from '../fields';
import { Block, Ruled, Section } from '../parts';
import type { QueuedPhoto } from '../photoQueue';
import { labelOf, labelsOf } from '../rowValues';
import { SheetRow } from '../SheetRow';
import { ProofRow } from './review/ProofRow';
import { Recap } from './review/Recap';
import { ReviewHero } from './review/ReviewHero';
import { StrengthCard } from './review/StrengthCard';
import { VisitTimes } from './review/VisitTimes';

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
export function ReviewStep({
  draft,
  errors,
  update,
  photos,
  token,
  onEdit,
  onClose,
}: ReviewStepProps) {
  const uploaded = photos.filter((photo) => photo.status === 'uploaded').length;
  const { percent, tips } = listingStrength(draft, uploaded);
  const fields = { draft, errors, update };

  // The shared rules know which step asks for each.
  const stepOf = new Map(postedHealth(draft, uploaded).tips.map((tip) => [tip.text, tip.step]));

  return (
    <>
      <ReviewHero draft={draft} photos={photos} token={token} />
      <StrengthCard
        percent={percent}
        tips={
          tips.length > 0
            ? tips.map((title) => {
                const step = stepOf.get(title);
                return {
                  icon: step === 'photos' ? 'camera' : 'pencil',
                  title,
                  link: step ? { label: 'Add', onPress: () => onEdit(step) } : undefined,
                };
              })
            : [
                {
                  icon: 'check',
                  title: 'Complete',
                  detail: 'Buyers have everything they need to decide.',
                },
              ]
        }
      />
      <Recap draft={draft} onEdit={onEdit} />
      <VisitTimes {...fields} />
      <Papers {...fields} onClose={onClose} />
      {draft.role === 'owner' ? <Choices {...fields} /> : null}
    </>
  );
}

function Papers({ draft, update, onClose }: FieldsProps & { onClose: () => void }) {
  const hasPapers = asksPapers(draft) || asksReraApproval(draft);
  if (!hasPapers && !draft.serverId) return null;
  return (
    <Section title="Your papers">
      <Block>
        <View>
          {asksPapers(draft) ? (
            <SheetRow
              icon="document"
              title="Papers I have"
              value={labelsOf(HELD_DOC_OPTIONS, draft.heldDocs)}
            >
              <CheckGroup
                legend="Papers I have"
                isLegendHidden
                options={HELD_DOC_OPTIONS}
                values={draft.heldDocs}
                onChange={(heldDocs) => update({ heldDocs })}
              />
            </SheetRow>
          ) : null}
          {asksKhata(draft) ? (
            <SheetRow icon="receipt" title="Khata" value={labelOf(KHATA_OPTIONS, draft.khata)}>
              <ChoiceGroup
                legend="The property's khata"
                isLegendHidden
                options={KHATA_OPTIONS}
                value={draft.khata}
                onChange={(khata) => update({ khata })}
              />
            </SheetRow>
          ) : null}
          {/* Once the draft is saved, proof of ownership can go up for any role before posting (the website offers it later, from My listings). */}
          {draft.serverId ? (
            <ProofRow
              listingId={draft.serverId}
              steps={postSteps(draft).length}
              onLeave={onClose}
            />
          ) : null}
          {asksReraApproval(draft) ? (
            <SheetRow
              icon="check"
              title="Layout approved by RERA"
              value={labelOf(YES_NO, draft.reraApproved)}
            >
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
        {hasPapers ? (
          <Ruled>
            <Note>Buyers see your papers and khata as your own word. We do not check them.</Note>
          </Ruled>
        ) : null}
      </Block>
    </Section>
  );
}

function Choices({ draft, update }: FieldsProps) {
  return (
    <Section title="Your choices">
      <Block>
        <View>
          <ToggleRow
            label="Agents and builders may contact me"
            detail="Turn off to stop them getting your number. Buyers see that you prefer no agents."
            isOn={!draft.noBrokerResponses}
            onChange={(isOn) => update({ noBrokerResponses: !isOn })}
          />
          <Ruled>
            <ToggleRow
              label="Listed only on Buy N Build"
              detail="Only our team sees this"
              isOn={draft.isExclusive}
              onChange={(isExclusive) => update({ isExclusive })}
            />
          </Ruled>
        </View>
      </Block>
    </Section>
  );
}
