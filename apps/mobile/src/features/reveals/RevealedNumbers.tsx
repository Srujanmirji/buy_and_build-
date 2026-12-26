import { Redirect, router, Stack, useSegments, type Href } from 'expo-router';
import { Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { hasPieces } from '@/features/account/layoutRules';
import { NoteCard } from '@/features/estate/NoteCard';
import { accountPath } from '@/features/navigation/sections';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { postedOn } from '@/features/requirements/requirementDisplay';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import type { IconName } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { useSession } from '@/lib/sessionContext';
import { bigNumberMaxScale, pageEdge, radius, refreshColors, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { InfoRow } from './CardParts';
import { formatPhone, formatPhoneShort } from './contactState';
import type { RevealedRow } from './revealedList';
import { useRevealedList } from './useReveals';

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
        <View style={[sides, styles.stack]}>
          <LoadingSkeleton label="Loading your reveals" variant="row" count={3} />
        </View>
      );
    }
    return (
      <View style={[sides, styles.stack]}>
        {reveals.error ? (
          // Over old rows: a reload that failed.
          <View>
            <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
              Could not load your reveals.
            </Text>
            <TextLink label="Try again" onPress={reveals.refetch} />
          </View>
        ) : null}
        {first ? (
          <>
            <SectionTitle title="Newest" />
            <FirstNumber row={first} />
          </>
        ) : (
          <HousePanel
            icon="phone"
            title="No numbers yet"
            message="Open a property or a business to see its owner’s number."
          />
        )}
        {others.length > 0 ? <SectionTitle title="Before that" /> : null}
        {others.map((row) => (
          <RevealRow key={row.id} row={row} />
        ))}
        {first ? (
          <NoteCard
            icon="info"
            title="Calling again is always free"
            message="A number you have seen stays here, and never uses up another one."
          />
        ) : null}
      </View>
    );
  };

  return (
    <View style={[styles.fill, { backgroundColor: c.surface }]}>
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
        <ScreenHeader leading="back" title="Numbers you have seen">
          {page ? <Allowance remaining={page.remaining} quota={page.quota} /> : null}
        </ScreenHeader>
        {body()}
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
    </View>
  );
}

/** "4 of 5 left", and a bar with one piece for each reveal of the month. */
function Allowance({ remaining, quota }: { remaining: number; quota: number }) {
  const c = useColors();
  // The empty part is the bar's own colour, darkened by what is written on it.
  const track = <View style={[StyleSheet.absoluteFill, styles.track, { backgroundColor: c.onHeader }]} />;
  return (
    <View accessible accessibilityLabel={`${remaining} of ${quota} free numbers left this month`}>
      <Text
        style={[textStyles.bigNumber, { color: c.onHeader }]}
        maxFontSizeMultiplier={bigNumberMaxScale}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {`${remaining} of ${quota} left`}
      </Text>
      <Text style={[textStyles.body, { color: c.onHeader }]}>Free numbers this month</Text>
      <View style={styles.bar}>
        {hasPieces(quota) ? (
          Array.from({ length: quota }, (_, index) => (
            <View key={index} style={styles.piece}>
              {index < remaining ? (
                <View style={[styles.filled, { backgroundColor: c.onHeader }]} />
              ) : (
                track
              )}
            </View>
          ))
        ) : (
          <View style={styles.piece}>
            {track}
            <View style={[styles.filled, { backgroundColor: c.onHeader, width: `${(100 * remaining) / quota}%` }]} />
          </View>
        )}
      </View>
    </View>
  );
}

const call = (phone: string) => void Linking.openURL(`tel:${phone}`);
const open = (page: NonNullable<RevealedRow['page']>) => router.push(page.href as Href);

const ICONS: Record<RevealedRow['kind'], IconName> = { Property: 'home', Business: 'briefcase', Project: 'building' };
const seenOn = (row: RevealedRow) => `Seen ${postedOn(row.revealedAt).replace(/^(?=\d)/, 'on ')}`;

/** Which of a row's numbers a call button is for, said only when there are two. */
const callLabel = (row: RevealedRow, phone: string) =>
  row.phones.length > 1 ? `Call ${row.title}, ${formatPhone(phone)}` : `Call ${row.title}`;

/** The newest reveal, large, with the screen's one main button. It works for a home since taken down, too. */
function FirstNumber({ row }: { row: RevealedRow }) {
  const c = useColors();
  const { page } = row;
  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      <InfoRow icon={ICONS[row.kind]} isTinted title={row.title} note={row.kind} />
      {row.phones.map((phone, index) => (
        <View key={phone} style={styles.number}>
          <Text style={[textStyles.display, { color: c.ink }]} maxFontSizeMultiplier={bigNumberMaxScale} selectable>
            {formatPhoneShort(phone)}
          </Text>
          {index === 0 ? <Text style={[textStyles.note, { color: c.muted }]}>{seenOn(row)}</Text> : null}
          <View style={styles.call}>
            <Button
              label="Call"
              variant={index === 0 ? 'primary' : 'secondary'}
              accessibilityLabel={callLabel(row, phone)}
              onPress={() => call(phone)}
            />
          </View>
        </View>
      ))}
      {page ? <Button label={page.label} variant="soft" onPress={() => open(page)} /> : null}
    </View>
  );
}

/** ponytail: not virtualised; reveals are capped each month, so the list stays short. */
function RevealRow({ row }: { row: RevealedRow }) {
  const c = useColors();
  const { page } = row;
  return (
    <View style={[styles.card, styles.linkLast, { backgroundColor: c.page }]}>
      <InfoRow icon={ICONS[row.kind]} isTinted title={row.title} note={row.kind} />
      {row.phones.map((phone) => (
        <View key={phone} style={styles.line}>
          <Text style={[textStyles.price, styles.grow, { color: c.ink }]} selectable>
            {formatPhoneShort(phone)}
          </Text>
          <Button
            label="Call"
            variant="soft"
            size="small"
            accessibilityLabel={callLabel(row, phone)}
            onPress={() => call(phone)}
          />
        </View>
      ))}
      <View style={[styles.line, styles.foot, { borderColor: c.line }]}>
        <Text style={[textStyles.note, styles.grow, { color: c.muted }]}>{seenOn(row)}</Text>
        {page ? (
          <TextLink
            label={page.label}
            accessibilityLabel={`${page.label}, ${row.title}`}
            isAtEnd
            onPress={() => open(page)}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: { flexDirection: 'row', gap: 6, marginTop: 12 },
  piece: { flex: 1, height: 12, borderRadius: radius.pill, overflow: 'hidden' },
  track: { opacity: 0.25 },
  filled: { height: '100%', borderRadius: radius.pill },
  stack: { paddingTop: 16, gap: 12 },
  card: { padding: 14, gap: 8, borderRadius: radius.card, borderCurve: 'continuous' },
  linkLast: { paddingBottom: 2 },
  number: { gap: 2 },
  call: { marginTop: 8 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  foot: { borderTopWidth: 1 },
  grow: { flexGrow: 1, flexShrink: 1 },
});
