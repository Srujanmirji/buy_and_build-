import { parseRupeesToPaise } from '@buybuild/utils/formatters';
import { MAINTENANCE_INCLUDED_OPTIONS, moneyText, pricingChoices } from '@buybuild/utils/listing-form/post-inputs';
import { MAINTENANCE_PERIOD_OPTIONS } from '@buybuild/utils/listing-form/post-options';
import { asksMembership } from '@buybuild/utils/listing-form/post-terms';
import { ChoiceGroup, Field, type FieldsProps } from '../../fields';
import { labelOf } from '../../rowValues';
import { MoneyRow, SheetRow, moneyValue } from '../../SheetRow';

/** Maintenance, with the club or membership charge in the same sheet; that charge alone where nothing is maintained. */
export function MaintenanceRow({ draft, errors, update, isIncludedAsked }: FieldsProps & { isIncludedAsked: boolean }) {
  const { asksMaintenanceAmount } = pricingChoices(draft);
  const asksMembershipCharge = asksMembership(draft);
  if (!isIncludedAsked && !asksMaintenanceAmount) {
    return asksMembershipCharge ? (
      <MoneyRow title="Club or membership charge" value={draft.membershipCharge} onChange={(membershipCharge) => update({ membershipCharge })} error={errors.membershipCharge} />
    ) : null;
  }
  const value =
    (asksMaintenanceAmount && moneyValue(draft.maintenance)) ||
    (isIncludedAsked && labelOf(MAINTENANCE_INCLUDED_OPTIONS, draft.maintenanceIncluded)) ||
    (asksMembershipCharge && draft.membershipCharge ? 'Added' : '');
  return (
    <SheetRow title="Maintenance charge" value={value} error={errors.maintenance ?? errors.membershipCharge}>
      {isIncludedAsked ? (
        <ChoiceGroup
          legend="Is maintenance included in the rent?"
          options={MAINTENANCE_INCLUDED_OPTIONS}
          value={draft.maintenanceIncluded}
          onChange={(maintenanceIncluded) => update({ maintenanceIncluded })}
          isOptional
        />
      ) : null}
      {asksMaintenanceAmount ? (
        <>
          <Field
            label="Maintenance charge"
            prefix="₹"
            keyboardType="decimal-pad"
            value={draft.maintenance}
            onChangeText={(text) => update({ maintenance: moneyText(text) })}
            error={errors.maintenance}
            isOptional
          />
          {parseRupeesToPaise(draft.maintenance) ? (
            <ChoiceGroup
              legend="Maintenance is paid"
              options={MAINTENANCE_PERIOD_OPTIONS}
              value={draft.maintenancePeriod || 'monthly'}
              onChange={(maintenancePeriod) => update({ maintenancePeriod })}
            />
          ) : null}
        </>
      ) : null}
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
    </SheetRow>
  );
}
