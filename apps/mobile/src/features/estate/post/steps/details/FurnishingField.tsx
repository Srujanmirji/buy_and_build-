import { useState } from 'react';
import { FURNISHING_OPTIONS } from '@buybuild/utils/listing-form/post-inputs';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { TextLink } from '@/features/ui/TextLink';
import { FurnishingItemsPicker } from '../../../FurnishingItemsPicker';
import { ChoiceGroup, FieldError, Note, type FieldsProps } from '../../fields';
import { furnishingNeed } from '../../stepPlan';

/**
 * Furnishing, then what comes with it. The design draws only the three chips,
 * so the items open in a sheet as a furnished answer is tapped, and again on
 * another tap: a furnished home may not be saved without them.
 */
export function FurnishingField({ draft, errors, update }: FieldsProps) {
  const [isOpen, setOpen] = useState(false);
  const close = () => setOpen(false);
  const need = furnishingNeed(draft);
  return (
    <>
      <ChoiceGroup
        legend="Furnishing"
        options={FURNISHING_OPTIONS}
        value={draft.furnishing}
        onChange={(furnishing) => {
          update({ furnishing });
          if (furnishing !== 'unfurnished') setOpen(true);
        }}
        error={errors.furnishingItems}
        isOptional
      />
      {errors.furnishingItems ? <TextLink label="Choose what comes with it" onPress={() => setOpen(true)} /> : null}
      <Sheet isVisible={isOpen} title="What comes with it" onClose={close} footer={<Button label="Done" onPress={close} />}>
        {need ? <Note>{`${need.hint} ${need.picked} picked so far.`}</Note> : null}
        <FieldError message={errors.furnishingItems} />
        <FurnishingItemsPicker items={draft.furnishingItems} onChange={(furnishingItems) => update({ furnishingItems })} />
      </Sheet>
    </>
  );
}
