import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { EMI_ASSUMED_ANNUAL_RATE_PERCENT, EMI_ASSUMED_YEARS } from '@buybuild/utils/loan';
import { formatINR, formatPropertyPrice } from '@buybuild/utils/formatters';
import { CalcPage } from '@/features/estate/calc/CalcPage';
import {
  MAX_AMOUNT_DIGITS,
  fitWords,
  lendingNote,
  loanFigures,
  loanFromPrice,
  paiseParam,
  rateLimit,
  tenureChoices,
  typedPaise,
  typedRate,
  typedYears,
  yearsLimit,
} from '@/features/estate/calc/calcModel';
import { SliderField } from '@/features/estate/calc/SliderField';
import { dealSearch } from '@/features/estate/deals';
import { openSearch } from '@/features/estate/openSearch';
import { BUDGETS } from '@/features/estate/searchFilters';
import { useCity } from '@/features/home/useCity';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { cleanNumber, groupIndian } from '@/features/ui/numberText';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StickyAction } from '@/features/ui/StickyAction';
import { TextField } from '@/features/ui/TextField';
import { TextLink } from '@/features/ui/TextLink';
import { displayMaxScale, radius, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';

/** Rupees. What the page starts from when no home sent its price. */
const START_PRICE = 5_000_000;
const LAKH = 100_000;
const MIN_PRICE = 10 * LAKH;
const MAX_PRICE = 500 * LAKH;

/** The price, and what is paid first when the bank lends the most it may. */
function startFrom(pricePaise: number) {
  const price = Math.round(pricePaise / 100);
  return { price: String(price), first: String(price - Number(loanFromPrice(pricePaise))) };
}

/**
 * The home loan calculator, opened from a home for sale with its `price`
 * (paise) and the words for it, `home`, in the address.
 */
export default function LoanCalculator() {
  const params = useLocalSearchParams<{ price?: string; home?: string }>();
  const start = startFrom(paiseParam(params.price) ?? START_PRICE * 100);
  const { city } = useCity();
  const [price, setPrice] = useState(start.price);
  const [first, setFirst] = useState(start.first);
  const [rate, setRate] = useState(String(EMI_ASSUMED_ANNUAL_RATE_PERCENT));
  const [years, setYears] = useState(String(EMI_ASSUMED_YEARS));
  const [income, setIncome] = useState('');
  const [existing, setExisting] = useState('');

  const pricePaise = typedPaise(price);
  const loanPaise = Math.max(0, pricePaise - typedPaise(first));
  const figures = loanFigures(loanPaise, typedRate(rate), typedYears(years));
  const limit = [rateLimit(rate), yearsLimit(years)].filter(Boolean).join(' ');
  useAnnounce(limit);

  const reset = () => {
    setPrice(start.price);
    setFirst(start.first);
    setRate(String(EMI_ASSUMED_ANNUAL_RATE_PERCENT));
    setYears(String(EMI_ASSUMED_YEARS));
    setIncome('');
    setExisting('');
  };
  const seeHomes = () => {
    const { purpose, filters } = dealSearch('buy', city.name);
    const band = BUDGETS.sale.find(
      ({ maxPaise }) => maxPaise === undefined || pricePaise <= maxPaise,
    );
    openSearch(purpose, { ...filters, budget: pricePaise > 0 ? (band?.id ?? '') : '' });
  };
  const missing =
    pricePaise > 0 && loanPaise === 0
      ? 'You pay all of it first, so there is no loan.'
      : 'Enter a price, a rate and the years.';

  return (
    <CalcPage
      title="Loan calculator"
      subtitle={typeof params.home === 'string' ? params.home.slice(0, 80) : undefined}
      footnote="An estimate to plan with, not an offer. A lender’s own rate, fees and rules decide the real figures. Keep money aside for registration and stamp duty too."
      footer={
        <StickyAction secondary={<Button label="Reset" variant="secondary" onPress={reset} />}>
          <Button label="Homes in budget" onPress={seeHomes} />
        </StickyAction>
      }
    >
      <Answer loanPaise={loanPaise} figures={figures} missing={limit || missing} />

      <OverlapCard>
        <SectionTitle title="Change the numbers" />
        <View style={styles.sliders}>
          <SliderField
            label="Home price"
            prefix="₹"
            value={price}
            onChange={setPrice}
            min={MIN_PRICE}
            max={MAX_PRICE}
            step={LAKH}
            ends={['₹10 L', '₹5 Cr']}
            maxLength={MAX_AMOUNT_DIGITS}
          />
          <View>
            <SliderField
              label="You pay first"
              prefix="₹"
              value={first}
              onChange={setFirst}
              min={0}
              max={Math.max(LAKH, Number(price))}
              step={LAKH / 2}
              ends={['Nothing', 'Full price']}
              maxLength={MAX_AMOUNT_DIGITS}
            />
            {pricePaise > 0 && typedPaise(first) > pricePaise ? (
              <Note>More than the home’s price.</Note>
            ) : null}
            {/* Only while the two are still the ones the page worked out. */}
            {price === start.price && first === start.first ? (
              <Note>{`The loan is ${lendingNote(pricePaise)}`}</Note>
            ) : null}
          </View>
          <SliderField
            label="Interest a year"
            suffix="%"
            value={rate}
            onChange={setRate}
            min={5}
            max={15}
            step={0.1}
            ends={['5%', '15%']}
            hasDecimals
            maxLength={5}
            hasError={rateLimit(rate) !== null}
          />
          <SliderField
            label="Years to pay"
            suffix="years"
            value={years}
            onChange={setYears}
            min={1}
            max={30}
            step={1}
            ends={['1 year', '30 years']}
            maxLength={2}
            hasError={yearsLimit(years) !== null}
          />
        </View>
      </OverlapCard>

      <Tenures choices={tenureChoices(loanPaise, typedRate(rate), typedYears(years))} />

      <OverlapCard>
        <SectionTitle title="Can you manage it?" />
        <View style={styles.fields}>
          <TextField
            label="Income at home, each month"
            prefix="₹"
            value={groupIndian(income)}
            onChangeText={(text) => setIncome(cleanNumber(text, false).slice(0, MAX_AMOUNT_DIGITS))}
            keyboardType="number-pad"
          />
          <TextField
            label="Loans you already pay, each month"
            prefix="₹"
            placeholder="0"
            value={groupIndian(existing)}
            onChangeText={(text) =>
              setExisting(cleanNumber(text, false).slice(0, MAX_AMOUNT_DIGITS))
            }
            keyboardType="number-pad"
          />
          {figures ? (
            <Fit words={fitWords(figures.emiPaise, typedPaise(existing), typedPaise(income))} />
          ) : null}
          <TextLink
            label="How much home can I afford?"
            onPress={() => router.push('/properties/affordability')}
          />
        </View>
      </OverlapCard>
    </CalcPage>
  );
}

function Note({ children }: { children: string }) {
  const c = useColors();
  return <Text style={[textStyles.note, styles.note, { color: c.muted }]}>{children}</Text>;
}

/** The monthly payment, and what the whole of it is made of. */
function Answer({
  loanPaise,
  figures,
  missing,
}: {
  loanPaise: number;
  figures: ReturnType<typeof loanFigures>;
  missing: string;
}) {
  const c = useColors();
  const card = [styles.answer, { backgroundColor: c.tint }];
  if (!figures) {
    return (
      <View style={card}>
        <Text style={[textStyles.body, { color: c.ink }]} accessibilityLiveRegion="polite">
          {missing}
        </Text>
      </View>
    );
  }
  const parts = [
    { label: 'Loan', paise: loanPaise, color: c.ink },
    { label: 'Interest', paise: figures.interestPaise, color: c.accent },
  ];
  return (
    <View accessible accessibilityLiveRegion="polite" style={card}>
      <Text style={[textStyles.labelSmall, { color: c.ink }]}>You pay each month</Text>
      <Text
        style={[textStyles.display, { color: c.ink }]}
        maxFontSizeMultiplier={displayMaxScale}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {formatINR(figures.emiPaise)}
      </Text>
      <View style={styles.bar}>
        {parts.map((part) => (
          // No interest at a zero rate: the loan is the whole bar.
          <View key={part.label} style={{ flex: part.paise, backgroundColor: part.color }} />
        ))}
      </View>
      <View style={styles.legend}>
        {parts.map((part) => (
          <View key={part.label} style={[styles.part, { borderColor: part.color }]}>
            <Text style={[textStyles.note, { color: c.ink }]}>{part.label}</Text>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>
              {formatPropertyPrice(part.paise)}
            </Text>
          </View>
        ))}
      </View>
      <View style={[styles.total, { borderColor: c.tintStrong }]}>
        <Text style={[textStyles.body, { color: c.ink }]}>You pay in all</Text>
        <Text style={[textStyles.price, { color: c.ink }]}>
          {formatPropertyPrice(loanPaise + figures.interestPaise)}
        </Text>
      </View>
    </View>
  );
}

function Tenures({ choices }: { choices: ReturnType<typeof tenureChoices> }) {
  const c = useColors();
  if (choices.length === 0) return null;
  return (
    <OverlapCard>
      <SectionTitle title="If you change the years" />
      {choices.map(({ years, isPick, emiPaise, interestPaise }) => (
        <View key={years} accessible style={styles.tenure}>
          <View style={styles.words}>
            <Text
              style={[textStyles.rowTitle, { color: c.ink }]}
            >{`${years} ${years === 1 ? 'year' : 'years'}${isPick ? ', your pick' : ''}`}</Text>
            <Text
              style={[textStyles.note, { color: c.muted }]}
            >{`Interest ${formatPropertyPrice(interestPaise)}`}</Text>
          </View>
          <Text style={[textStyles.price, { color: c.ink }]}>{formatINR(emiPaise)}</Text>
        </View>
      ))}
    </OverlapCard>
  );
}

function Fit({ words }: { words: ReturnType<typeof fitWords> }) {
  const c = useColors();
  if (!words) return null;
  const ink = words.isFit ? c.good : c.danger;
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      style={[styles.fit, { backgroundColor: words.isFit ? c.goodPale : c.dangerPale }]}
    >
      <Icon name={words.isFit ? 'check' : 'warning'} size={21} color={ink} />
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{words.title}</Text>
        <Text style={[textStyles.body, { color: c.ink }]}>{words.line}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { marginTop: 8 },
  answer: { marginTop: 12, padding: 16, borderRadius: radius.card, borderCurve: 'continuous' },
  bar: {
    height: 14,
    marginTop: 12,
    flexDirection: 'row',
    gap: 3,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 },
  part: { flexGrow: 1, flexBasis: 120, paddingLeft: 8, borderLeftWidth: 4 },
  total: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
  },
  sliders: { marginTop: 12, gap: 20 },
  fields: { marginTop: 12, gap: 14 },
  tenure: {
    minHeight: 56,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  words: { flex: 1 },
  fit: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
});
