import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { amenityQuestions, lockInDigits, ruleChoices, rulesHeading } from '@buybuild/utils/listing-form/amenities';
import { MAX_LOCK_IN_MONTHS } from '@buybuild/utils/listing-form/post-branches';
import { digits, timeText } from '@buybuild/utils/listing-form/post-inputs';
import { ALSO_ALLOWED_OPTIONS, alsoAllowedPatch, alsoAllowedTicks, livingAsks } from '@buybuild/utils/listing-form/post-living';
import { TENANT_OPTIONS } from '@buybuild/utils/listing-form/post-property';
import { displayMaxScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { ChoiceGroup, CheckGroup, FieldError, Note, type FieldsProps } from '../../fields';
import { Block, PalePanel } from '../../parts';
import { hasRules } from '../../stepPlan';
import { CountTile, TileRow } from '../details/CountTile';
import { OutlinedCard } from '../details/OutlinedCard';
import { IconTiles } from '../pricing/IconTiles';
import { BigField } from './BigField';

const ALLOWED = ruleChoices('Allowed', 'Not allowed');
/** The longest notice the shared rules take, which they do not export. */
const MAX_NOTICE_MONTHS = 12;
/** Under this a day count and its unit do not fit: the two fields then stack. */
const SPAN_WIDTH = 130;

const TENANT_ICONS = { family: 'family', bachelor_men: 'user', bachelor_women: 'user', company: 'briefcase' } as const;

/**
 * The owner's rules for a rental (PostRules) or a PG (PostPgRules), under what
 * comes with it: who may rent, food, pets, a PG's gate and notice, the
 * lease's lock-in. Rules the owner sets for the place, not labels on the people
 * who ask.
 */
export function RulesRows(fields: FieldsProps) {
  const { draft, errors, update } = fields;
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  const living = livingAsks(draft);
  // Maintenance is asked with the price, on the pricing step.
  if (!hasRules(draft)) return null;

  const rule = (legend: string, key: 'guests' | 'nonVeg' | 'pets', isSubLegend = false) => (
    <ChoiceGroup
      legend={legend}
      isSegmented
      isSubLegend={isSubLegend}
      isOptional={!isSubLegend}
      options={ALLOWED}
      value={draft[key]}
      onChange={(value) => update({ [key]: value })}
    />
  );

  return (
    <View style={styles.rules}>
      {ask.pgRules ? (
        <>
          <OutlinedCard>
            <View style={styles.tight}>
              <BigField
                label="Gate closes at (optional)"
                icon="clock"
                keyboardType="numbers-and-punctuation"
                placeholder="22:30"
                value={draft.gateClosesAt}
                onChangeText={(text) => update({ gateClosesAt: timeText(text) })}
                error={errors.gateClosesAt}
              />
              <Note>24-hour time. Leave empty if there is no curfew.</Note>
            </View>
          </OutlinedCard>
          {rule('Overnight guests', 'guests')}
        </>
      ) : null}
      {ask.homeRules && !living.flatmates ? (
        <Block title="Who can rent it?">
          <Note>Leave all unticked if anyone can.</Note>
          <IconTiles
            legend="Who can rent it"
            options={TENANT_OPTIONS}
            icons={TENANT_ICONS}
            values={draft.tenants}
            onChange={(tenants) => update({ tenants })}
            columns={2}
          />
        </Block>
      ) : null}
      {ask.homeRules ? (
        <Block title={rulesHeading(draft.propertyType)} isOptional>
          <OutlinedCard>
            {ask.nonVeg ? rule('Non-veg cooking', 'nonVeg', true) : null}
            {rule('Pets', 'pets', true)}
          </OutlinedCard>
        </Block>
      ) : ask.nonVeg ? (
        rule('Non-veg cooking', 'nonVeg')
      ) : null}
      {living.houseRules ? (
        <CheckGroup
          legend="Also allowed"
          options={ALSO_ALLOWED_OPTIONS}
          values={alsoAllowedTicks(draft)}
          onChange={(values) => update(alsoAllowedPatch(draft, values))}
        />
      ) : null}
      {living.pg ? <PgSpans {...fields} /> : <LeaseSpans {...fields} />}
    </View>
  );
}

/** A PG counts its notice and lock-in in days. */
function PgSpans({ draft, errors, update }: FieldsProps) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const span = { flexGrow: 1, flexBasis: SPAN_WIDTH * Math.min(fontScale, displayMaxScale) };
  return (
    <Block title="Lock-in and notice" isOptional>
      <PalePanel>
        <View style={styles.spans}>
          <View style={styles.pair}>
            <View style={span}>
              <BigField
                label="Notice period"
                suffix="days"
                keyboardType="number-pad"
                value={draft.pgNoticeDays}
                onChangeText={(text) => update({ pgNoticeDays: digits(text, 3) })}
                error={errors.pgNoticeDays}
              />
            </View>
            <View style={span}>
              <BigField
                label="Lock-in"
                suffix="days"
                keyboardType="number-pad"
                value={draft.pgLockInDays}
                onChangeText={(text) => update({ pgLockInDays: digits(text, 3) })}
                error={errors.pgLockInDays}
              />
            </View>
          </View>
          <Text style={[textStyles.bodySmall, { color: c.ink }]}>Notice can be up to 365 days and lock-in up to 730. Use 0 for no lock-in.</Text>
        </View>
      </PalePanel>
    </Block>
  );
}

/** A lease counts both in months. A shop's lease may not ask for both. */
function LeaseSpans({ draft, errors, update }: FieldsProps) {
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  if (!ask.lockIn && !ask.notice) return null;
  const lockInLength = lockInDigits(draft.category);
  return (
    <Block title="Lock-in and notice, in months" isOptional>
      <TileRow>
        {ask.lockIn ? (
          <CountTile
            isTyped
            label="Lock-in period"
            value={draft.lockInMonths}
            onChange={(lockInMonths) => update({ lockInMonths: digits(lockInMonths, lockInLength) })}
            max={Math.min(10 ** lockInLength - 1, MAX_LOCK_IN_MONTHS)}
          />
        ) : null}
        {ask.notice ? (
          <CountTile
            isTyped
            label="Notice period"
            value={draft.noticeMonths}
            onChange={(noticeMonths) => update({ noticeMonths: digits(noticeMonths, 2) })}
            max={MAX_NOTICE_MONTHS}
          />
        ) : null}
      </TileRow>
      <FieldError message={errors.lockInMonths} />
      <FieldError message={errors.noticeMonths} />
      <Note>{[ask.lockIn && 'Lock-in: 0 for none.', ask.notice && 'Notice: up to 12 months.'].filter(Boolean).join(' ')}</Note>
    </Block>
  );
}

const styles = StyleSheet.create({
  rules: { gap: 28 },
  tight: { gap: 8 },
  spans: { gap: 12 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
