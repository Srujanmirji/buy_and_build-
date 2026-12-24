import { Redirect, router, Stack, useSegments, type Href } from 'expo-router';
import { Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { hasPieces } from '@/features/account/layoutRules';
import { accountPath } from '@/features/navigation/sections';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { useSession } from '@/lib/sessionContext';
import { displayMaxScale, pageEdge, radius, refreshColors, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { formatPhone } from './contactState';
import type { RevealedRow } from './revealedList';
import { useRevealedList } from './useReveals';

/** How far the first number's card reaches up into the header. */
const LIFT = { counted: 96, plain: 0 };
/** The month's count is drawn about this much larger than the display size. */
const COUNT_SCALE = 1.6;

/**
 * The numbers this account has been given, and how many are left: a page under
 * Account.
 *
 * These are the person's own reveals, numbers they already asked for and were
 * given, so showing them again here is not a disclosure, and calling one
 * costs nothing.
 */
export function RevealedNumbers() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const segments = useSegments();
  const { user, isRestoring, uncheckedReason } = useSession();
  const reveals = useRevealedList(user?.id ?? null);
  const { isScrolled, scrolling } = useScrolled();
  const { page } = reveals;

  if (!isRestoring && !user && uncheckedReason === null)
    return <Redirect href={accountPath(segments)} />;

  const lift = page && page.rows.length > 0 ? LIFT.counted : LIFT.plain;
  const [first, ...others] = page?.rows ?? [];
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  const body = () => {
    if (uncheckedReason !== null) return <SessionUnchecked />;
    if (!page) {
      return reveals.error ? (
        <ScreenState
          kind="error"
          title="Could not load your reveals"
          message={reveals.error}
          action={{ label: 'Try again', onPress: reveals.refetch }}
        />
      ) : (
        <View style={[sides, styles.loading]}>
          <LoadingSkeleton label="Loading your reveals" variant="row" count={3} />
        </View>
      );
    }
    return (
      <View style={sides}>
        {first ? (
          <OverlapCard lift={lift}>
            <FirstNumber row={first} />
          </OverlapCard>
        ) : (
          <View style={styles.none}>
            <HousePanel
              tone="properties"
              icon="phone"
              title="No numbers yet"
              message="Open a property or a business to see its owner’s number."
            />
          </View>
        )}
        {/* Over old rows: a reload that failed. */}
        {reveals.error ? (
          <View style={styles.stale}>
            <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
              Could not load your reveals.
            </Text>
            <TextLink label="Try again" onPress={reveals.refetch} />
          </View>
        ) : null}
        {others.length > 0 ? (
          <View style={[styles.list, { borderColor: c.line }]}>
            {others.map((row, index) => (
              <RevealRow key={row.id} row={row} isFirst={index === 0} />
            ))}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View style={[styles.fill, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        contentContainerStyle={{ paddingBottom: PAGE_END + tabSpace }}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          <RefreshControl
            refreshing={reveals.isRefreshing}
            onRefresh={reveals.refetch}
            {...refreshColors}
          />
        }
        {...scrolling}
      >
        <ScreenHeader tone="properties" leading="back" overlap={lift}>
          <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
            Numbers you have revealed
          </Text>
          {page ? <Allowance remaining={page.remaining} quota={page.quota} /> : null}
        </ScreenHeader>
        {body()}
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="properties" />
    </View>
  );
}

/** "4 of 5", and a bar with one piece for each reveal of the month. */
function Allowance({ remaining, quota }: { remaining: number; quota: number }) {
  const c = useColors();
  const { display } = textStyles;
  const size = {
    fontSize: display.fontSize * COUNT_SCALE,
    lineHeight: display.lineHeight * COUNT_SCALE,
  };
  return (
    <View accessible accessibilityLabel={`${remaining} of ${quota} free reveals left this month`}>
      <Text
        style={[display, size, { color: c.ink }]}
        maxFontSizeMultiplier={displayMaxScale}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {`${remaining} of ${quota}`}
      </Text>
      <Text style={[textStyles.body, { color: c.ink }]}>free reveals left this month</Text>
      {hasPieces(quota) ? (
        <View style={styles.bar}>
          {Array.from({ length: quota }, (_, index) => (
            <View
              key={index}
              style={[
                styles.piece,
                { borderColor: c.ink, backgroundColor: index < remaining ? c.ink : undefined },
              ]}
            />
          ))}
        </View>
      ) : (
        <View style={styles.bar}>
          <View style={[styles.piece, styles.whole, { borderColor: c.ink }]}>
            <View
              style={[
                styles.filled,
                { backgroundColor: c.ink, width: `${(100 * remaining) / quota}%` },
              ]}
            />
          </View>
        </View>
      )}
    </View>
  );
}

const call = (phone: string) => void Linking.openURL(`tel:${phone}`);
const open = (page: NonNullable<RevealedRow['page']>) => router.push(page.href as Href);

/** The newest reveal, large, with the screen's one orange button. It works for a home since taken down, too. */
function FirstNumber({ row }: { row: RevealedRow }) {
  const c = useColors();
  const { page } = row;
  return (
    <View>
      <Badge label={row.kind} tone="properties" />
      <Text
        style={[textStyles.heading, styles.firstTitle, { color: c.ink }]}
        accessibilityRole="header"
      >
        {row.title}
      </Text>
      {row.phones.map((phone, index) => (
        <View key={phone} style={styles.firstPhone}>
          <Text style={[textStyles.title, { color: c.ink }]} selectable>
            {formatPhone(phone)}
          </Text>
          <View style={styles.firstCall}>
            <Button
              label="Call"
              icon="phone"
              variant={index === 0 ? 'primary' : 'secondary'}
              accessibilityLabel={
                row.phones.length > 1
                  ? `Call ${row.title}, ${formatPhone(phone)}`
                  : `Call ${row.title}`
              }
              onPress={() => call(phone)}
            />
          </View>
        </View>
      ))}
      {page ? <TextLink label={page.label} onPress={() => open(page)} /> : null}
    </View>
  );
}

/** ponytail: not virtualised; reveals are capped each month, so the list stays short. */
function RevealRow({ row, isFirst }: { row: RevealedRow; isFirst: boolean }) {
  const c = useColors();
  const { page } = row;
  return (
    <View style={[styles.row, !isFirst && [styles.rule, { borderTopColor: c.line }]]}>
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]} accessibilityRole="header">
          {row.title}
        </Text>
        {row.phones.map((phone) => (
          <Text key={phone} style={[textStyles.body, { color: c.ink }]} selectable>
            {formatPhone(phone)}
          </Text>
        ))}
        <View style={styles.badge}>
          <Badge label={row.kind} tone="properties" />
        </View>
        {page ? (
          <TextLink
            label={page.label}
            accessibilityLabel={`${page.label}, ${row.title}`}
            onPress={() => open(page)}
          />
        ) : null}
      </View>
      <View style={styles.calls}>
        {row.phones.map((phone) => (
          <Button
            key={phone}
            label="Call"
            icon="phone"
            variant="secondary"
            size="pill"
            accessibilityLabel={
              row.phones.length > 1
                ? `Call ${row.title}, ${formatPhone(phone)}`
                : `Call ${row.title}`
            }
            onPress={() => call(phone)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: { flexDirection: 'row', gap: 6, marginTop: 16 },
  piece: { flex: 1, height: 14, borderWidth: 1.5, borderRadius: radius.pill },
  whole: { overflow: 'hidden' },
  filled: { height: '100%' },
  loading: { paddingTop: 12 },
  none: { marginTop: 24 },
  firstTitle: { marginTop: 10 },
  firstPhone: { marginTop: 2 },
  firstCall: { marginTop: 14 },
  stale: { marginTop: 12 },
  list: {
    marginTop: 16,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16 },
  rule: { borderTopWidth: 1 },
  words: { flex: 1, gap: 2 },
  badge: { marginTop: 6 },
  calls: { gap: 8 },
});
