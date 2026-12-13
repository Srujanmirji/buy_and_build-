import { View } from 'react-native';
import { amenityQuestions, lockInDigits, ruleChoices, rulesHeading } from '@buybuild/utils/listing-form/amenities';
import { digits, timeText } from '@buybuild/utils/listing-form/post-inputs';
import { ALSO_ALLOWED_OPTIONS, alsoAllowedPatch, alsoAllowedTicks, livingAsks } from '@buybuild/utils/listing-form/post-living';
import { TENANT_OPTIONS } from '@buybuild/utils/listing-form/post-property';
import { CheckGroup, ChoiceGroup, Field, Subhead, fieldStyles, type FieldsProps } from '../../fields';

const ALLOWED = ruleChoices('Allowed', 'Not allowed');

/** The owner's rules for a rental: who may rent, food, pets, a PG's gate and notice, the lease's lock-in. */
export function RulesFields({ draft, errors, update }: FieldsProps) {
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  const living = livingAsks(draft);
  // Maintenance is asked with the price, on the pricing step.
  const hasRules = ask.homeRules || ask.nonVeg || ask.lockIn || ask.notice || ask.pgRules;
  if (!hasRules) return null;

  return (
    <>
      {/* Rules the owner sets for the place, not labels on the people who ask. */}
      <Subhead>{rulesHeading(draft.propertyType)}</Subhead>
      {ask.pgRules ? (
        <>
          <Field
            label="Gate closes at"
            isOptional
            keyboardType="numbers-and-punctuation"
            placeholder="22:30"
            value={draft.gateClosesAt}
            onChangeText={(text) => update({ gateClosesAt: timeText(text) })}
            hint="24-hour time, HH:MM. Leave empty if there is no curfew."
            error={errors.gateClosesAt}
          />
          <ChoiceGroup legend="Overnight guests" options={ALLOWED} value={draft.guests} onChange={(guests) => update({ guests })} isOptional />
        </>
      ) : null}
      {ask.homeRules && !living.flatmates ? (
        <CheckGroup
          legend="Who can rent it"
          options={TENANT_OPTIONS}
          values={draft.tenants}
          onChange={(tenants) => update({ tenants })}
          hint="Leave all unticked if anyone can."
        />
      ) : null}
      {ask.nonVeg ? (
        <ChoiceGroup legend="Non-veg cooking" options={ALLOWED} value={draft.nonVeg} onChange={(nonVeg) => update({ nonVeg })} isOptional />
      ) : null}
      {ask.homeRules ? <ChoiceGroup legend="Pets" options={ALLOWED} value={draft.pets} onChange={(pets) => update({ pets })} isOptional /> : null}
      {living.houseRules ? (
        <CheckGroup
          legend="Also allowed"
          options={ALSO_ALLOWED_OPTIONS}
          values={alsoAllowedTicks(draft)}
          onChange={(values) => update(alsoAllowedPatch(draft, values))}
        />
      ) : null}
      {living.pg ? (
        <View style={fieldStyles.row}>
          <View style={fieldStyles.half}>
            <Field
              label="Notice period"
              isOptional
              keyboardType="number-pad"
              suffix="days"
              value={draft.pgNoticeDays}
              onChangeText={(text) => update({ pgNoticeDays: digits(text, 3) })}
              hint="Up to 365."
              error={errors.pgNoticeDays}
            />
          </View>
          <View style={fieldStyles.half}>
            <Field
              label="Lock-in"
              isOptional
              keyboardType="number-pad"
              suffix="days"
              value={draft.pgLockInDays}
              onChangeText={(text) => update({ pgLockInDays: digits(text, 3) })}
              hint="Up to 730. 0 for none."
              error={errors.pgLockInDays}
            />
          </View>
        </View>
      ) : null}
      {(ask.lockIn || ask.notice) && !living.pg ? (
        <View style={fieldStyles.row}>
          {ask.lockIn ? (
            <View style={fieldStyles.half}>
              <Field
                label="Lock-in period"
                isOptional
                keyboardType="number-pad"
                suffix="months"
                value={draft.lockInMonths}
                onChangeText={(text) => update({ lockInMonths: digits(text, lockInDigits(draft.category)) })}
                hint="0 for none."
                error={errors.lockInMonths}
              />
            </View>
          ) : null}
          {ask.notice ? (
            <View style={fieldStyles.half}>
              <Field
                label="Notice period"
                isOptional
                keyboardType="number-pad"
                suffix="months"
                value={draft.noticeMonths}
                onChangeText={(text) => update({ noticeMonths: digits(text, 2) })}
                hint="Up to 12."
                error={errors.noticeMonths}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </>
  );
}
