import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { EMI_ASSUMED_ANNUAL_RATE_PERCENT, EMI_ASSUMED_YEARS } from '@buybuild/utils/loan';
import { formatINR } from '@buybuild/utils/formatters';
import { CalcPage, RateAndTenure } from '@/features/estate/calc/CalcPage';
import {
  MAX_AMOUNT_DIGITS,
  lendingNote,
  loanFigures,
  loanFromPrice,
  paiseParam,
  rateLimit,
  typedPaise,
  typedRate,
  typedYears,
  yearsLimit,
} from '@/features/estate/calc/calcModel';
import { Button } from '@/features/ui/Button';
import { NumberField } from '@/features/ui/NumberField';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { displayMaxScale, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** How far the answer reaches up into the header. */
const LIFT = 48;

/**
 * The home loan calculator, opened from a home for sale with its `price`
 * (paise) and the words for it, `home`, in the address.
 */
export default function LoanCalculator() {
  const params = useLocalSearchParams<{ price?: string; home?: string }>();
  const price = paiseParam(params.price);
  const startLoan = price === null ? '' : loanFromPrice(price);
  const [loan, setLoan] = useState(startLoan);
  const [rate, setRate] = useState(String(EMI_ASSUMED_ANNUAL_RATE_PERCENT));
  const [years, setYears] = useState(String(EMI_ASSUMED_YEARS));
  const figures = loanFigures(typedPaise(loan), typedRate(rate), typedYears(years));

  return (
    <CalcPage
      title="Home loan EMI"
      subtitle={typeof params.home === 'string' ? params.home.slice(0, 80) : undefined}
      overlap={LIFT}
      footnote="An estimate to plan with, not an offer. A lender’s own rate, fees and rules decide the real figures."
    >
      <OverlapCard lift={LIFT} padding={18}>
        <Answer
          loanPaise={typedPaise(loan)}
          figures={figures}
          limit={rateLimit(rate) ?? yearsLimit(years)}
        />
      </OverlapCard>
      <View>
        <NumberField
          label="Loan amount"
          value={loan}
          onChangeText={setLoan}
          maxLength={MAX_AMOUNT_DIGITS}
        />
        {/* Only while the amount is still the one worked out from the price. */}
        {price !== null && loan === startLoan ? <Note>{lendingNote(price)}</Note> : null}
      </View>
      <RateAndTenure rate={rate} onRate={setRate} years={years} onYears={setYears} />
      <Button
        label="How much home can I afford?"
        onPress={() => router.push('/properties/affordability')}
      />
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
  limit,
}: {
  loanPaise: number;
  figures: ReturnType<typeof loanFigures>;
  limit: string | null;
}) {
  const c = useColors();
  if (!figures) {
    return (
      <Text style={[textStyles.body, { color: c.ink }]} accessibilityLiveRegion="polite">
        {limit ?? 'Enter a loan, rate and tenure.'}
      </Text>
    );
  }
  const parts = [
    { label: 'Loan', paise: loanPaise, color: c.ink },
    { label: 'Total interest', paise: figures.interestPaise, color: c.properties },
  ];
  return (
    <View accessible accessibilityLiveRegion="polite">
      <Text style={[textStyles.labelSmall, { color: c.ink }]}>You would pay</Text>
      <Text
        style={[textStyles.display, { color: c.ink }]}
        maxFontSizeMultiplier={displayMaxScale}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {formatINR(figures.emiPaise)}
      </Text>
      <Text
        style={[textStyles.body, { color: c.ink }]}
      >{`a month, for ${figures.months} months`}</Text>
      <View style={styles.bar}>
        {parts.map((part) => (
          // No interest at a zero rate: the loan is the whole bar.
          <View key={part.label} style={{ flex: part.paise, backgroundColor: part.color }} />
        ))}
      </View>
      <View style={styles.legend}>
        {parts.map((part) => (
          <View key={part.label} style={styles.part}>
            <View style={styles.key}>
              <View style={[styles.swatch, { backgroundColor: part.color }]} />
              <Text style={[textStyles.bodySmall, { color: c.ink }]}>{part.label}</Text>
            </View>
            <Text style={[textStyles.price, { color: c.ink }]}>{formatINR(part.paise)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { marginTop: 8 },
  bar: {
    height: 44,
    marginTop: 14,
    flexDirection: 'row',
    gap: 4,
    borderRadius: radius.segment,
    overflow: 'hidden',
  },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 14 },
  part: { flexGrow: 1, flexBasis: 130 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 12, height: 12, borderRadius: radius.checkbox / 2 },
});
