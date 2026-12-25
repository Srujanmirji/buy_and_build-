import type { ReactNode } from 'react';
import { Stack } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { cleanNumber } from '@/features/ui/numberText';
import { ScreenHeader, type ScreenHeaderProps } from '@/features/ui/ScreenHeader';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextField } from '@/features/ui/TextField';
import { useFieldInView } from '@/features/ui/useFieldInView';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useBottomInset } from '@/lib/useBottomInset';
import { useKeyboardCover } from '@/lib/useKeyboardInset';

/** A calculator's page: the tinted title, then the answer card and its fields, kept above the keyboard. */
export function CalcPage({
  title,
  subtitle,
  art,
  overlap,
  footnote,
  children,
}: Pick<ScreenHeaderProps, 'title' | 'subtitle' | 'art'> & {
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
          art={art}
          overlap={overlap}
        />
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
  return (
    <View style={styles.pair}>
      <View style={styles.half}>
        <TextField
          label="Interest rate"
          suffix="% a year"
          value={rate}
          onChangeText={(text) => onRate(cleanNumber(text, true))}
          keyboardType="decimal-pad"
          maxLength={5}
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
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { paddingHorizontal: pageEdge, gap: 16 },
  // Wraps to two rows when large text leaves no room for both.
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  half: { flexGrow: 1, flexBasis: 130 },
});
