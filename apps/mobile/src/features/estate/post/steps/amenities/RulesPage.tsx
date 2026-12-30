import { StyleSheet, Text, View } from 'react-native';
import { amenityQuestions, lockInDigits, ruleChoices, rulesHeading } from '@buybuild/utils/listing-form/amenities';
import { MAX_LOCK_IN_MONTHS } from '@buybuild/utils/listing-form/post-branches';
import { digits, timeText } from '@buybuild/utils/listing-form/post-inputs';
import { ALSO_ALLOWED_OPTIONS, alsoAllowedPatch, alsoAllowedTicks, livingAsks } from '@buybuild/utils/listing-form/post-living';
import { MAX_NOTICE_MONTHS, TENANT_OPTIONS } from '@buybuild/utils/listing-form/post-property';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { CheckGroup, ChoiceGroup, Field, Note, ReadField, fieldStyles, type FieldsProps } from '../../fields';
import { Block, Section, TipCard } from '../../parts';
import { amenitiesLine, named } from '../../rowValues';
import { CountRow, Counts } from '../details/CountRow';
import { IconTiles } from '../pricing/IconTiles';
import { ruleLines, type RuleKind } from './rulesRead';

const ALLOWED = ruleChoices('Allowed', 'Not allowed');
const TENANTS = named(TENANT_OPTIONS, { bachelor_men: 'Single men', bachelor_women: 'Single women' });
const TENANT_ICONS = { family: 'family', bachelor_men: 'user', bachelor_women: 'user', company: 'briefcase' } as const;
const LINE_ICONS: Record<RuleKind, IconName> = { time: 'clock', allowed: 'check', refused: 'block', stay: 'calendar', notice: 'bell' };

/**
 * The owner's rules for a rental (PostRules) or a PG (PostPgRules), on step
 * 6's second page: who may rent, food, pets, a PG's gate and notice, the
 * lease's lock-in. Rules the owner sets for the place, not labels on the people
 * who ask.
 */
export function RulesPage({ onAmenities, ...fields }: FieldsProps & { onAmenities: () => void }) {
  const { draft, errors, update } = fields;
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  const living = livingAsks(draft);
  const rule = (legend: string, key: 'guests' | 'nonVeg' | 'pets') => (
    <ChoiceGroup legend={legend} isSegmented options={ALLOWED} value={draft[key]} onChange={(value) => update({ [key]: value })} />
  );

  return (
    <>
      <AmenitiesDone line={amenitiesLine(draft)} onPress={onAmenities} />
      {ask.homeRules && !living.flatmates ? (
        <Section title="Who can rent it?">
          <IconTiles legend="Who can rent it" options={TENANTS} icons={TENANT_ICONS} values={draft.tenants} onChange={(tenants) => update({ tenants })} columns={2} height={78} />
          <Note>Leave all empty if anyone can.</Note>
        </Section>
      ) : null}
      {ask.pgRules ? (
        <Block title="Gate timing" isOptional>
          <ReadField
            label="Gate closes at"
            keyboardType="numbers-and-punctuation"
            placeholder="22:30"
            value={draft.gateClosesAt}
            read={timeText}
            onChangeText={(gateClosesAt) => update({ gateClosesAt })}
            error={errors.gateClosesAt}
            hint="24-hour time. Leave empty if guests can come and go any time."
          />
        </Block>
      ) : null}
      {ask.pgRules || ask.nonVeg || ask.homeRules || living.houseRules ? (
        <Block title={living.pg ? 'In the PG' : rulesHeading(draft.propertyType)} isOptional>
          {ask.pgRules ? rule('Overnight visitors', 'guests') : null}
          {ask.nonVeg ? rule('Cooking non-veg', 'nonVeg') : null}
          {ask.homeRules ? rule('Pets', 'pets') : null}
          {living.houseRules ? (
            <CheckGroup
              legend="Also allowed"
              options={ALSO_ALLOWED_OPTIONS}
              values={alsoAllowedTicks(draft)}
              onChange={(values) => update(alsoAllowedPatch(draft, values))}
              hint="Tap only what you allow."
            />
          ) : null}
        </Block>
      ) : null}
      {living.pg ? <PgStay {...fields} /> : <LeaseStay {...fields} />}
      <ReadBack {...fields} />
    </>
  );
}

function AmenitiesDone({ line, onPress }: { line: string; onPress: () => void }) {
  const c = useColors();
  return (
    <View style={[styles.done, { backgroundColor: c.page }]}>
      <View style={[styles.circle, { backgroundColor: line ? c.goodPale : c.tint }]}>
        <Icon name={line ? 'check' : 'plus'} size={20} color={line ? c.good : c.ink} />
      </View>
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{line ? 'Amenities are done' : 'No amenities picked'}</Text>
        {line ? <Text style={[textStyles.caption, { color: c.muted }]}>{line}</Text> : null}
      </View>
      <Button label={line ? 'Change' : 'Add'} accessibilityLabel={line ? 'Change amenities' : 'Add amenities'} size="small" variant="soft" onPress={onPress} />
    </View>
  );
}

/** A PG counts its notice and lock-in in days. */
function PgStay({ draft, errors, update }: FieldsProps) {
  const span = (label: string, key: 'pgLockInDays' | 'pgNoticeDays') => (
    <View style={fieldStyles.half}>
      <Field label={label} suffix="days" keyboardType="number-pad" value={draft[key]} onChangeText={(text) => update({ [key]: digits(text, 3) })} error={errors[key]} />
    </View>
  );
  return (
    <Block title="Stay and notice" isOptional>
      <View style={fieldStyles.row}>
        {span('Shortest stay', 'pgLockInDays')}
        {span('Notice', 'pgNoticeDays')}
      </View>
      <Note>Stay can be up to 730 days and notice up to 365. Type 0 for no fixed stay.</Note>
    </Block>
  );
}

/** A lease counts both in months. A shop's lease may not ask for both. */
function LeaseStay({ draft, errors, update }: FieldsProps) {
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  if (!ask.lockIn && !ask.notice) return null;
  const lockInLength = lockInDigits(draft.category);
  return (
    <Block title="Stay and notice" isOptional>
      <Counts>
        {ask.lockIn ? (
          <CountRow
            isTyped
            label="Shortest stay"
            detail="Months before they can leave, 0 for none"
            value={draft.lockInMonths}
            onChange={(lockInMonths) => update({ lockInMonths: digits(lockInMonths, lockInLength) })}
            max={Math.min(10 ** lockInLength - 1, MAX_LOCK_IN_MONTHS)}
            error={errors.lockInMonths}
          />
        ) : null}
        {ask.notice ? (
          <CountRow
            isTyped
            label="Notice"
            detail={`Months to tell you before leaving, up to ${MAX_NOTICE_MONTHS}`}
            value={draft.noticeMonths}
            onChange={(noticeMonths) => update({ noticeMonths: digits(noticeMonths, 2) })}
            max={MAX_NOTICE_MONTHS}
            error={errors.noticeMonths}
          />
        ) : null}
      </Counts>
    </Block>
  );
}

/** The rules said back as they will be read. */
function ReadBack({ draft }: FieldsProps) {
  const c = useColors();
  const lines = ruleLines(draft);
  if (lines.length === 0) return null;
  if (draft.propertyType !== 'pg') {
    return (
      <TipCard icon="info" title="How tenants will read it">
        {lines.map((line) => `${line.text}.`).join(' ')}
      </TipCard>
    );
  }
  return (
    <View style={[styles.guests, { backgroundColor: c.tint }]}>
      <SectionTitle title="What guests will see" variant="heading" />
      {lines.map((line) => (
        <View key={line.text} style={styles.line}>
          <Icon name={LINE_ICONS[line.kind]} size={18} color={c.ink} />
          <Text style={[textStyles.body, styles.words, { color: c.ink }]}>{line.text}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  done: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  circle: { width: 42, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1 },
  guests: { padding: 14, gap: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
