import { amenityQuestions } from '@buybuild/utils/listing-form/amenities';
import { type FieldsProps } from '../../fields';
import { Block, PalePanel } from '../../parts';
import { DepositFields } from './DepositRow';
import { MaintenanceBlock } from './MaintenanceRow';
import { RentalTerms, RentToggles, UtilitiesBlock } from './RentalTerms';

/** Everything under a home's (or land's) monthly rent, all of it on the page. */
export function RentPricing(fields: FieldsProps) {
  const { draft } = fields;
  return (
    <>
      <RentToggles {...fields} />
      <Block title="Deposit" isOptional>
        <PalePanel>
          <DepositFields {...fields} />
        </PalePanel>
      </Block>
      <MaintenanceBlock {...fields} isIncludedAsked={amenityQuestions(draft.propertyType, draft.purpose).maintenance} />
      <UtilitiesBlock {...fields} />
      <RentalTerms {...fields} />
    </>
  );
}
