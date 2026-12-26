import { View } from 'react-native';
import { amenityQuestions } from '@buybuild/utils/listing-form/amenities';
import { YES_NO, digits, percentText } from '@buybuild/utils/listing-form/post-inputs';
import { ToggleRow } from '@/features/ui/ToggleRow';
import { ChoiceGroup, Field, Note, fieldStyles, type FieldsProps } from '../../fields';
import { Block, SumLines } from '../../parts';
import { BrokerageCard, Deposit, OffersCard, RentCovers, UpkeepCard } from './terms';
import { rentByYear } from './totals';

/** Everything under a commercial lease's monthly rent. */
export function LeasePricing(fields: FieldsProps) {
  const { draft, update } = fields;
  return (
    <>
      <Block title="Deposit">
        <Deposit {...fields} />
        <ToggleRow label="Deposit can be discussed" isOn={draft.isDepositNegotiable} onChange={(isDepositNegotiable) => update({ isDepositNegotiable })} />
      </Block>
      <Lease {...fields} />
      <Block title="Power backup">
        <ChoiceGroup
          legend="Are generator and UPS charges in the rent?"
          isSegmented
          options={YES_NO}
          value={draft.isDgUpsIncluded}
          onChange={(isDgUpsIncluded) => update({ isDgUpsIncluded })}
        />
      </Block>
      <UpkeepCard {...fields} isIncludedAsked={amenityQuestions(draft.propertyType, draft.purpose).maintenance} />
      <Block title="Other terms" isOptional>
        <RentCovers {...fields} />
      </Block>
      <OffersCard {...fields} />
      <BrokerageCard {...fields} />
    </>
  );
}

function Lease({ draft, errors, update }: FieldsProps) {
  const years = rentByYear(draft);
  return (
    <Block title="The lease" isOptional>
      <View style={fieldStyles.row}>
        <View style={fieldStyles.half}>
          <Field
            label="Lease length"
            keyboardType="number-pad"
            value={draft.leaseDuration}
            onChangeText={(text) => update({ leaseDuration: digits(text, 2) })}
            suffix="years"
            error={errors.leaseDuration}
          />
        </View>
        <View style={fieldStyles.half}>
          <Field
            label="Rise each year"
            keyboardType="decimal-pad"
            value={draft.rentEscalation}
            onChangeText={(text) => update({ rentEscalation: percentText(text) })}
            suffix="%"
            error={errors.rentEscalation}
          />
        </View>
      </View>
      {years.length > 0 ? (
        <>
          <Note>Rent, a month</Note>
          <SumLines lines={years} />
        </>
      ) : null}
    </Block>
  );
}
