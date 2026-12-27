import { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import {
  AFFORDABLE_SHARE_OF_INCOME,
  EMI_ASSUMED_ANNUAL_RATE_PERCENT,
  EMI_ASSUMED_YEARS,
} from '@buybuild/utils/loan';
import { CalcPage, RateAndTenure } from '@/features/estate/calc/CalcPage';
import {
  MAX_AMOUNT_DIGITS,
  affordabilityWords,
  rateLimit,
  rateWords,
  typedPaise,
  typedRate,
  typedYears,
  yearsLimit,
} from '@/features/estate/calc/calcModel';
import { Button } from '@/features/ui/Button';
import { NumberField } from '@/features/ui/NumberField';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { StickyAction } from '@/features/ui/StickyAction';
import { cleanNumber, groupIndian } from '@/features/ui/numberText';
import { TextField } from '@/features/ui/TextField';
import { displayMaxScale, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The website's other two sums: what an income can carry, and a price per square foot. Its starting figures too. */
export default function AffordabilityCalculator() {
  const c = useColors();
  const [income, setIncome] = useState('100000');
  const [existing, setExisting] = useState('0');
  const [rate, setRate] = useState(String(EMI_ASSUMED_ANNUAL_RATE_PERCENT));
  const [years, setYears] = useState(String(EMI_ASSUMED_YEARS));
  const answer = affordabilityWords(
    typedPaise(income),
    typedPaise(existing),
    typedRate(rate),
    typedYears(years),
  );
  const line = rateLimit(rate) ?? yearsLimit(years) ?? answer.line;

  return (
    <CalcPage
      title="How much home can I afford?"
      footnote="Estimates to plan with, not offers. A lender’s own rate, fees and rules decide the real figures."
      footer={
        <StickyAction>
          <Button
            label="See homes for sale"
            onPress={() =>
              router.dismissTo({ pathname: '/properties', params: { purpose: 'sale' } })
            }
          />
        </StickyAction>
      }
    >
      <View
        accessible
        accessibilityLiveRegion="polite"
        style={[styles.answer, { backgroundColor: c.tint }]}
      >
        {answer.amount ? (
          <>
            <Text style={[textStyles.labelSmall, { color: c.ink }]}>Homes up to about</Text>
            <Text
              style={[textStyles.display, { color: c.ink }]}
              maxFontSizeMultiplier={displayMaxScale}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {answer.amount}
            </Text>
          </>
        ) : null}
        <Text style={[textStyles.body, { color: c.ink }]}>{line}</Text>
      </View>
      <OverlapCard>
        <View style={styles.fields}>
          <NumberField
            label="Monthly take-home pay"
            value={income}
            onChangeText={setIncome}
            maxLength={MAX_AMOUNT_DIGITS}
          />
          <TextField
            label="EMIs you already pay (a month)"
            prefix="₹"
            value={groupIndian(existing)}
            onChangeText={(text) =>
              setExisting(cleanNumber(text, false).slice(0, MAX_AMOUNT_DIGITS))
            }
            keyboardType="number-pad"
          />
          <RateAndTenure rate={rate} onRate={setRate} years={years} onYears={setYears} />
          <Text style={[textStyles.note, { color: c.muted }]}>
            {`Assumes all your EMIs stay within ${AFFORDABLE_SHARE_OF_INCOME * 100}% of take-home pay, and the RBI’s limits on how much of the price a bank may lend.`}
          </Text>
        </View>
      </OverlapCard>
      <PricePerSqft />
    </CalcPage>
  );
}

function PricePerSqft() {
  const c = useColors();
  const [price, setPrice] = useState('7500000');
  const [area, setArea] = useState('1200');
  const rate = rateWords(typedPaise(price), area);
  return (
    <OverlapCard>
      <View style={styles.fields}>
        <Text style={[textStyles.titleSmall, { color: c.ink }]} accessibilityRole="header">
          Price per square foot
        </Text>
        <View style={styles.pair}>
          <View style={styles.half}>
            <TextField
              label="Price"
              prefix="₹"
              value={groupIndian(price)}
              onChangeText={(text) =>
                setPrice(cleanNumber(text, false).slice(0, MAX_AMOUNT_DIGITS))
              }
              keyboardType="number-pad"
            />
          </View>
          <View style={styles.half}>
            <TextField
              label="Area"
              suffix="sq ft"
              value={groupIndian(area)}
              onChangeText={(text) => setArea(cleanNumber(text, false).slice(0, 7))}
              keyboardType="number-pad"
            />
          </View>
        </View>
        <View accessible accessibilityLiveRegion="polite">
          {rate ? (
            <Text style={[textStyles.title, { color: c.ink }]}>
              {rate}
              <Text style={[textStyles.body, styles.per]}> per sq ft</Text>
            </Text>
          ) : (
            <Text style={[textStyles.body, { color: c.ink }]}>Enter a price and an area.</Text>
          )}
        </View>
        <Text style={[textStyles.note, { color: c.ink }]}>
          Compare like with like: built-up and carpet area give different rates.
        </Text>
      </View>
    </OverlapCard>
  );
}

const styles = StyleSheet.create({
  answer: { marginTop: 12, padding: 16, borderRadius: radius.card, borderCurve: 'continuous' },
  fields: { gap: 14 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  half: { flexGrow: 1, flexBasis: 130 },
  per: { letterSpacing: 0 },
});
