import { useState } from 'react';
import { Stack, router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CompareNotices } from '@/features/estate/compare/CompareNotices';
import { compareTitle } from '@/features/estate/compare/compareModel';
import { CompareSheet } from '@/features/estate/compare/CompareSheet';
import { COMPARE_LIFT, CompareTable } from '@/features/estate/compare/CompareTable';
import { useComparedListings, useComparePicks } from '@/features/estate/compare/useCompare';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { minTouch, pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useBottomInset } from '@/lib/useBottomInset';

/** The picked properties side by side. The picks are this phone's (`useComparePicks`). */
export default function Compare() {
  const c = useColors();
  const bottom = useBottomInset();
  const { picks, isReady, setPicks } = useComparePicks();
  const { listings, gone, isLoading, failed, retry } = useComparedListings(picks);
  const [isChanging, setChanging] = useState(false);
  const { isScrolled, scrolling } = useScrolled();
  const title = compareTitle(listings);
  const hasColumns = listings.length > 0;
  const remove = (codes: readonly string[]) =>
    setPicks(picks.filter((code) => !codes.includes(code)));

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.page, { paddingBottom: 32 + bottom }]}
      >
        <ScreenHeader
          tone="properties"
          leading="back"
          title={title}
          overlap={hasColumns ? COMPARE_LIFT : 0}
          right={
            picks.length > 0 ? (
              <Pressable
                onPress={() => setChanging(true)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.change,
                  { backgroundColor: c.page },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[textStyles.labelSmall, { color: c.ink }]}>
                  {title === 'Compare homes' ? 'Change homes' : 'Change listings'}
                </Text>
              </Pressable>
            ) : undefined
          }
        />
        <View style={[styles.body, hasColumns && styles.lifted]}>
          <CompareNotices
            gone={gone}
            onRemove={remove}
            failed={hasColumns ? failed : []}
            onRetry={retry}
          />
          {hasColumns ? (
            <>
              <CompareTable listings={listings} onRemove={(code) => remove([code])} />
              {isLoading ? (
                <LoadingSkeleton label="Loading the rest" variant="row" count={1} />
              ) : null}
            </>
          ) : !isReady || isLoading ? (
            <LoadingSkeleton label="Loading comparison" variant="full" count={1} />
          ) : null}
        </View>
        {!hasColumns && isReady && !isLoading ? (
          failed.length > 0 ? (
            <ScreenState
              kind="error"
              title="Couldn't load these"
              message="Check your connection, then try again."
              action={{ label: 'Try again', onPress: retry }}
            />
          ) : (
            <ScreenState
              kind="empty"
              title="Nothing to compare yet"
              message="Open a property and choose Compare, on up to 3 of them."
              action={{
                label: 'Browse properties',
                onPress: () => router.dismissTo('/properties'),
              }}
            />
          )
        ) : null}
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="properties" />
      <CompareSheet
        isVisible={isChanging}
        title={title}
        onClose={() => setChanging(false)}
        onCompare={() => setChanging(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  change: {
    minHeight: minTouch,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  pressed: { opacity: 0.75 },
  page: { flexGrow: 1 },
  body: { paddingHorizontal: pageEdge, paddingTop: 12, gap: 12 },
  // The columns reach up into the header.
  lifted: { marginTop: -COMPARE_LIFT - 12 },
});
