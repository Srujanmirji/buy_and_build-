import { amenityQuestions } from '@buybuild/utils/listing-form/amenities';
import { RENT_MODE_OPTIONS } from '@buybuild/utils/listing-form/post-options';
import { ChoiceGroup, type FieldsProps } from '../../fields';
import { Block, SumCard } from '../../parts';
import { BrokerageCard, Deposit, OffersCard, RentCovers, UpkeepCard } from './terms';
import { moveInSum } from './totals';

/** Everything under a home's (or land's) monthly rent. */
export function RentPricing(fields: FieldsProps) {
  const { draft, update } = fields;
  const sum = moveInSum(draft);
  return (
    <>
      <Block title="Deposit">
        <Deposit {...fields} />
      </Block>
      <UpkeepCard {...fields} isIncludedAsked={amenityQuestions(draft.propertyType, draft.purpose).maintenance} />
      {sum ? <SumCard title="What a tenant pays to move in" {...sum} /> : null}
      <Block title="Rent terms">
        {draft.category === 'residential' ? (
          <ChoiceGroup
            legend="Rent or lease"
            isSegmented
            options={RENT_MODE_OPTIONS}
            value={draft.rentMode}
            onChange={(rentMode) => update({ rentMode })}
            hint="Lease here means one big amount and no monthly rent."
          />
        ) : null}
        <RentCovers {...fields} />
      </Block>
      <OffersCard {...fields} />
      <BrokerageCard {...fields} />
    </>
  );
}
