import type { ReactNode } from 'react';
import { Stack } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { rateLimit, yearsLimit } from '@/features/estate/calc/calcModel';
import { cleanNumber } from '@/features/ui/numberText';
import { ScreenHeader, type ScreenHeaderProps } from '@/features/ui/ScreenHeader';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextField } from '@/features/ui/TextField';
import { useFieldInView } from '@/features/ui/useFieldInView';
import { pageEdge, scale, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { useBottomInset } from '@/lib/useBottomInset';
import { useKeyboardCover } from '@/lib/useKeyboardInset';

/** The room under the title that a picture stands in, and how far below it the picture reaches. */
const PICTURE_ROOM = 78;
const PICTURE_DROP = 46;

/** A calculator's page: the tinted title, then the answer card and its fields, kept above the keyboard. */
export function CalcPage({
  title,
  subtitle,
  picture,
  overlap,
  footnote,
  children,
}: Pick<ScreenHeaderProps, 'title' | 'subtitle'> & {
  /** Stands at the foot of the tint, behind the answer card. It follows the title, however tall that is. */
  picture?: ReactNode;
  overlap: number;
  footnote: string;
  children: ReactNode;
}) {
  const c = useColors();
  const bottom = useBottomInset();
  const keyboard = useKeyboardCover();
  const fieldInView = useFieldInView(keyboard > 0);
  const { isScrolled, scrolling } = useScrolled();
  return (
    <View style={[styles.screen, { backgroundColor: c.page, paddingBottom: keyboard }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 32 + (keyboard > 0 ? 0 : bottom) }}
        {...fieldInView}
        onScroll={(event) => {
          fieldInView.onScroll(event);
          scrolling.onScroll(event);
        }}
      >
        <ScreenHeader
          tone="properties"
          leading="back"
          title={title}
          subtitle={subtitle}
          overlap={overlap}
        >
          {picture ? (
            <View style={styles.room}>
              <View style={styles.picture}>{picture}</View>
            </View>
          ) : null}
        </ScreenHeader>
        <View style={styles.body}>
          {children}
          <Text style={[textStyles.note, { color: c.muted }]}>{footnote}</Text>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="properties" />
    </View>
  );
}

/** The two figures both loan sums rest on, side by side as drawn. */
export function RateAndTenure({
  rate,
  onRate,
  years,
  onYears,
}: {
  rate: string;
  onRate: (next: string) => void;
  years: string;
  onYears: (next: string) => void;
}) {
  const c = useColors();
  const rateError = rateLimit(rate);
  const yearsError = yearsLimit(years);
  const error = [rateError, yearsError].filter(Boolean).join(' ');
  useAnnounce(error);
  return (
    <View style={styles.rates}>
      <View style={styles.pair}>
        <View style={styles.half}>
          <TextField
            label="Interest rate"
            suffix="% a year"
            value={rate}
            onChangeText={(text) => onRate(cleanNumber(text, true))}
            keyboardType="decimal-pad"
            maxLength={5}
            hasError={rateError !== null}
          />
        </View>
        <View style={styles.half}>
          <TextField
            label="Tenure"
            suffix="years"
            value={years}
            onChangeText={(text) => onYears(cleanNumber(text, false))}
            keyboardType="number-pad"
            maxLength={2}
            hasError={yearsError !== null}
          />
        </View>
      </View>
      {error ? <Text style={[textStyles.note, { color: c.danger }]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { paddingHorizontal: pageEdge, gap: 16 },
  room: { height: PICTURE_ROOM * scale },
  // Past the right edge of the screen, as drawn.
  picture: { position: 'absolute', right: -pageEdge - 34, bottom: -PICTURE_DROP },
  rates: { gap: 8 },
  // Wraps to two rows when large text leaves no room for both.
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  half: { flexGrow: 1, flexBasis: 130 },
});
