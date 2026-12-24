import { amenityQuestions, lockInDigits, ruleChoices, rulesHeading } from '@buybuild/utils/listing-form/amenities';
import { digits, timeText } from '@buybuild/utils/listing-form/post-inputs';
import { ALSO_ALLOWED_OPTIONS, alsoAllowedPatch, alsoAllowedTicks, livingAsks } from '@buybuild/utils/listing-form/post-living';
import { TENANT_OPTIONS } from '@buybuild/utils/listing-form/post-property';
import { CheckGroup, ChoiceGroup, Field, Space, type FieldsProps } from '../../fields';
import { labelOf, labelsOf } from '../../rowValues';
import { RowGroup, SheetRow } from '../../SheetRow';

const ALLOWED = ruleChoices('Allowed', 'Not allowed');

/** "3 months", or nothing until it is answered. */
const spanValue = (count: string, unit: string) => count && `${count} ${count === '1' ? unit : `${unit}s`}`;

/** The owner's rules for a rental: who may rent, food, pets, a PG's gate and notice, the lease's lock-in. One row each. */
export function RulesRows({ draft, errors, update }: FieldsProps) {
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  const living = livingAsks(draft);
  // Maintenance is asked with the price, on the pricing step.
  const hasRules = ask.homeRules || ask.nonVeg || ask.lockIn || ask.notice || ask.pgRules;
  if (!hasRules) return null;

  return (
    <>
      <Space size={44} />
      {/* Rules the owner sets for the place, not labels on the people who ask. */}
      <RowGroup title={rulesHeading(draft.propertyType)}>
        {ask.pgRules ? (
          <>
            <SheetRow title="Gate closes at" value={draft.gateClosesAt} error={errors.gateClosesAt}>
              <Field
                label="Gate closes at"
                keyboardType="numbers-and-punctuation"
                placeholder="22:30"
                value={draft.gateClosesAt}
                onChangeText={(text) => update({ gateClosesAt: timeText(text) })}
                hint="24-hour time, HH:MM. Leave empty if there is no curfew."
                error={errors.gateClosesAt}
              />
            </SheetRow>
            <SheetRow title="Overnight guests" value={labelOf(ALLOWED, draft.guests)}>
              <ChoiceGroup legend="Overnight guests" options={ALLOWED} value={draft.guests} onChange={(guests) => update({ guests })} isLegendHidden />
            </SheetRow>
          </>
        ) : null}
        {ask.homeRules && !living.flatmates ? (
          <SheetRow title="Who can rent it" value={labelsOf(TENANT_OPTIONS, draft.tenants)}>
            <CheckGroup
              legend="Who can rent it"
              options={TENANT_OPTIONS}
              values={draft.tenants}
              onChange={(tenants) => update({ tenants })}
              hint="Leave all unticked if anyone can."
              isLegendHidden
            />
          </SheetRow>
        ) : null}
        {ask.nonVeg ? (
          <SheetRow title="Non-veg cooking" value={labelOf(ALLOWED, draft.nonVeg)}>
            <ChoiceGroup legend="Non-veg cooking" options={ALLOWED} value={draft.nonVeg} onChange={(nonVeg) => update({ nonVeg })} isLegendHidden />
          </SheetRow>
        ) : null}
        {ask.homeRules ? (
          <SheetRow title="Pets" value={labelOf(ALLOWED, draft.pets)}>
            <ChoiceGroup legend="Pets" options={ALLOWED} value={draft.pets} onChange={(pets) => update({ pets })} isLegendHidden />
          </SheetRow>
        ) : null}
        {living.houseRules ? (
          <SheetRow title="Also allowed" value={labelsOf(ALSO_ALLOWED_OPTIONS, alsoAllowedTicks(draft))}>
            <CheckGroup
              legend="Also allowed"
              options={ALSO_ALLOWED_OPTIONS}
              values={alsoAllowedTicks(draft)}
              onChange={(values) => update(alsoAllowedPatch(draft, values))}
              isLegendHidden
            />
          </SheetRow>
        ) : null}
        {living.pg ? (
          <>
            <SheetRow title="Notice period" value={spanValue(draft.pgNoticeDays, 'day')} error={errors.pgNoticeDays}>
              <Field
                label="Notice period"
                keyboardType="number-pad"
                suffix="days"
                value={draft.pgNoticeDays}
                onChangeText={(text) => update({ pgNoticeDays: digits(text, 3) })}
                hint="Up to 365."
                error={errors.pgNoticeDays}
              />
            </SheetRow>
            <SheetRow title="Lock-in" value={spanValue(draft.pgLockInDays, 'day')} error={errors.pgLockInDays}>
              <Field
                label="Lock-in"
                keyboardType="number-pad"
                suffix="days"
                value={draft.pgLockInDays}
                onChangeText={(text) => update({ pgLockInDays: digits(text, 3) })}
                hint="Up to 730. 0 for none."
                error={errors.pgLockInDays}
              />
            </SheetRow>
          </>
        ) : null}
        {ask.lockIn && !living.pg ? (
          <SheetRow title="Lock-in period" value={spanValue(draft.lockInMonths, 'month')} error={errors.lockInMonths}>
            <Field
              label="Lock-in period"
              keyboardType="number-pad"
              suffix="months"
              value={draft.lockInMonths}
              onChangeText={(text) => update({ lockInMonths: digits(text, lockInDigits(draft.category)) })}
              hint="0 for none."
              error={errors.lockInMonths}
            />
          </SheetRow>
        ) : null}
        {ask.notice && !living.pg ? (
          <SheetRow title="Notice period" value={spanValue(draft.noticeMonths, 'month')} error={errors.noticeMonths}>
            <Field
              label="Notice period"
              keyboardType="number-pad"
              suffix="months"
              value={draft.noticeMonths}
              onChangeText={(text) => update({ noticeMonths: digits(text, 2) })}
              hint="Up to 12."
              error={errors.noticeMonths}
            />
          </SheetRow>
        ) : null}
      </RowGroup>
    </>
  );
}
