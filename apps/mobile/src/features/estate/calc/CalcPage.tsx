import type { ReactNode } from 'react';
import { Stack } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { rateLimit, yearsLimit } from '@/features/estate/calc/calcModel';
import { NoteCard } from '@/features/estate/NoteCard';
import { cleanNumber } from '@/features/ui/numberText';
import { ScreenHeader, type ScreenHeaderProps } from '@/features/ui/ScreenHeader';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextField } from '@/features/ui/TextField';
import { useFieldInView } from '@/features/ui/useFieldInView';
import { pageEdge, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { useBottomInset } from '@/lib/useBottomInset';
import { useKeyboardCover } from '@/lib/useKeyboardInset';

/** A calculator's page: the title, then the answer card and its fields, kept above the keyboard. */
export function CalcPage({
  title,
  subtitle,
  footnote,
  footer,
  children,
}: Pick<ScreenHeaderProps, 'title' | 'subtitle'> & {
  footnote: string;
  /** Buttons that stay in view. They make way for the keyboard. */
  footer?: ReactNode;
  children: ReactNode;
}) {
  const c = useColors();
  const bottom = useBottomInset();
  const keyboard = useKeyboardCover();
  const fieldInView = useFieldInView(keyboard > 0);
  const { isScrolled, scrolling } = useScrolled();
  return (
    <View style={[styles.screen, { backgroundColor: c.surface, paddingBottom: keyboard }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 32 + (keyboard > 0 || footer ? 0 : bottom) }}
        {...fieldInView}
        onScroll={(event) => {
          fieldInView.onScroll(event);
          scrolling.onScroll(event);
        }}
      >
        <ScreenHeader leading="back" title={title} subtitle={subtitle} />
        <View style={styles.body}>
          {children}
          <View style={styles.guide}>
            <NoteCard isPlain icon="info" title="This is only a guide" message={footnote} />
          </View>
        </View>
      </ScrollView>
      {keyboard > 0 ? null : footer}
      <StatusBarCover isShown={isScrolled} />
    </View>
  );
}

/** The two figures an income's loan rests on, side by side. */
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
  body: { paddingHorizontal: pageEdge },
  guide: { marginTop: 12 },
  rates: { gap: 8 },
  // Wraps to two rows when large text leaves no room for both.
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  half: { flexGrow: 1, flexBasis: 130 },
});
