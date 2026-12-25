import { StyleSheet, View } from 'react-native';
import { parseRupeesToPaise } from '@buybuild/utils/formatters';
import { MAINTENANCE_INCLUDED_OPTIONS, moneyText, pricingChoices } from '@buybuild/utils/listing-form/post-inputs';
import { MAINTENANCE_PERIOD_OPTIONS } from '@buybuild/utils/listing-form/post-options';
import { asksMembership } from '@buybuild/utils/listing-form/post-terms';
import { ChoiceGroup, Field, type FieldsProps } from '../../fields';
import { Block } from '../../parts';
import { labelOf } from '../../rowValues';
import { MoneyRow, SheetRow, moneyValue } from '../../SheetRow';

type Props = FieldsProps & { isIncludedAsked: boolean };

const INCLUDED_QUESTION = 'Is maintenance included in the rent?';

function Included({ draft, update, isHidden = false }: FieldsProps & { isHidden?: boolean }) {
  return (
    <ChoiceGroup
      legend={INCLUDED_QUESTION}
      isSubLegend
      isLegendHidden={isHidden}
      isSegmented
      options={MAINTENANCE_INCLUDED_OPTIONS}
      value={draft.maintenanceIncluded}
      onChange={(maintenanceIncluded) => update({ maintenanceIncluded })}
    />
  );
}

/** The charge, and once there is one, how often it is paid. */
function Amount({ draft, errors, update }: FieldsProps) {
  return (
    <>
      <Field
        label="Maintenance charge"
        prefix="₹"
        keyboardType="decimal-pad"
        value={draft.maintenance}
        onChangeText={(text) => update({ maintenance: moneyText(text) })}
        error={errors.maintenance}
      />
      {parseRupeesToPaise(draft.maintenance) ? (
        <ChoiceGroup
          legend="Maintenance is paid"
          isSubLegend
          options={MAINTENANCE_PERIOD_OPTIONS}
          value={draft.maintenancePeriod || 'monthly'}
          onChange={(maintenancePeriod) => update({ maintenancePeriod })}
        />
      ) : null}
    </>
  );
}

/** Maintenance on the page, as a home for rent draws it; only what this kind of property is asked. */
export function MaintenanceBlock({ isIncludedAsked, ...fields }: Props) {
  const { draft, errors, update } = fields;
  const { asksMaintenanceAmount } = pricingChoices(draft);
  const asksMembershipCharge = asksMembership(draft);
  if (!isIncludedAsked && !asksMaintenanceAmount && !asksMembershipCharge) return null;

  return (
    <Block title="Maintenance" isOptional>
      <View style={styles.fields}>
        {isIncludedAsked ? <Included {...fields} /> : null}
        {asksMaintenanceAmount ? <Amount {...fields} /> : null}
        {asksMembershipCharge ? (
          <Field
            label="Club or membership charge"
            prefix="₹"
            keyboardType="decimal-pad"
            value={draft.membershipCharge}
            onChangeText={(text) => update({ membershipCharge: moneyText(text) })}
            error={errors.membershipCharge}
            isOptional
          />
        ) : null}
      </View>
    </Block>
  );
}

/** The same questions as rows of a card, for a sale or a commercial lease. */
export function MaintenanceRows({ isIncludedAsked, ...fields }: Props) {
  const { draft, errors, update } = fields;
  const { asksMaintenanceAmount } = pricingChoices(draft);
  const period = labelOf(MAINTENANCE_PERIOD_OPTIONS, draft.maintenancePeriod || 'monthly').toLowerCase();
  const amount = moneyValue(draft.maintenance);

  return (
    <>
      {isIncludedAsked ? (
        <SheetRow title={INCLUDED_QUESTION} value={labelOf(MAINTENANCE_INCLUDED_OPTIONS, draft.maintenanceIncluded)}>
          <Included {...fields} isHidden />
        </SheetRow>
      ) : null}
      {asksMaintenanceAmount ? (
        <SheetRow title="Maintenance charge" value={amount && `${amount} ${period}`} error={errors.maintenance}>
          <Amount {...fields} />
        </SheetRow>
      ) : null}
      {asksMembership(draft) ? (
        <MoneyRow
          title="Club or membership charge"
          value={draft.membershipCharge}
          onChange={(membershipCharge) => update({ membershipCharge })}
          error={errors.membershipCharge}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 20 },
});
