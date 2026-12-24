import { amenityQuestions } from '@buybuild/utils/listing-form/amenities';
import { ToggleRow } from '@/features/ui/ToggleRow';
import { type FieldsProps } from '../../fields';
import { Block, ToggleCard } from '../../parts';
import { RowGroup } from '../../SheetRow';
import { BrokerageRow } from './BrokerageRow';
import { LeaseBlock } from './CommercialTerms';
import { DepositFields } from './DepositRow';
import { MaintenanceRows } from './MaintenanceRow';
import { RentalRows, RentToggles } from './RentalTerms';

/** Everything under a commercial lease's monthly rent: the lease and the deposit on the page, the rest behind rows. */
export function LeasePricing(fields: FieldsProps) {
  const { draft, update } = fields;
  return (
    <>
      <LeaseBlock {...fields} />
      <Block title="Deposit" isOptional>
        <DepositFields {...fields} />
        <ToggleCard>
          <ToggleRow
            label="Deposit is negotiable"
            isOn={draft.isDepositNegotiable}
            onChange={(isDepositNegotiable) => update({ isDepositNegotiable })}
          />
        </ToggleCard>
      </Block>
      <Block title="About the rent">
        <RentToggles {...fields} />
      </Block>
      <RowGroup title="Other terms">
        <MaintenanceRows {...fields} isIncludedAsked={amenityQuestions(draft.propertyType, draft.purpose).maintenance} />
        <RentalRows {...fields} />
        <BrokerageRow {...fields} />
      </RowGroup>
    </>
  );
}
