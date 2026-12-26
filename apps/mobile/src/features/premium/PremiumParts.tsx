import { router } from 'expo-router';
import { Linking, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { IconRow } from '@/features/account/IconRow';
import { NoteCard } from '@/features/account/NoteCard';
import { NoteLine } from '@/features/account/NoteLine';
import { RowCard } from '@/features/account/RowCard';
import { useRevealedList } from '@/features/reveals/useReveals';
import { Button } from '@/features/ui/Button';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { dayWords } from '@/lib/dayWords';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { STORE_NAME } from './PlanCards';

/** A free account against Premium for buyers. `members` is left out by an older server, and its row with it. */
export function WhatBuyersGet({ free, members }: { free: number; members: number | undefined }) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  // The two columns grow with the letters, so neither word breaks.
  const cell = { width: 48 * fontScale };
  const premium = { width: 84 * fontScale };
  const rows: [string, string, string][] = [
    ...(members === undefined ? [] : [['Owner numbers a month', String(free), String(members)] as [string, string, string]]),
    ['Call a number again', 'Free', 'Free'],
    ['Save homes and searches', 'Yes', 'Yes'],
    ['Post your own property', 'Yes', 'Yes'],
  ];
  return (
    <View style={styles.section}>
      <SectionTitle title="What buyers get" />
      <View style={[styles.table, { backgroundColor: c.page }]}>
        <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={styles.what} />
          <Text style={[textStyles.note, styles.cell, cell, { color: c.muted }]}>Free</Text>
          <View style={[styles.premium, premium]}>
            <Text style={[textStyles.noteStrong, styles.tag, { color: c.onInk, backgroundColor: c.ink }]}>Premium</Text>
          </View>
        </View>
        {rows.map(([what, plain, paid], index) => (
          <View
            key={what}
            accessible
            accessibilityLabel={`${what}: free ${plain}, Premium ${paid}`}
            style={[styles.row, index > 0 && [styles.line, { borderTopColor: c.line }]]}
          >
            <Text style={[textStyles.body, styles.what, { color: c.ink }]}>{what}</Text>
            <Text style={[textStyles.body, styles.cell, cell, { color: c.muted }]}>{plain}</Text>
            <Text style={[textStyles.label, styles.premium, premium, { color: c.ink }]}>{paid}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function AboutMoney() {
  return (
    <View style={styles.money}>
      <SectionTitle title="About the money" />
      <View>
        <OverlapCard padding={16}>
          <View style={styles.lines}>
            <NoteLine icon="card" text={`Payment is charged to your ${STORE_NAME} account every month until you cancel.`} />
            <NoteLine icon="block" text={`Cancel in your ${STORE_NAME} subscription settings, at least 24 hours before the renewal date.`} />
            <NoteLine icon="calendar" text="If you cancel, you keep Premium until the end of the period you paid for." />
          </View>
        </OverlapCard>
      </View>
    </View>
  );
}

/** The last two owners this account saw the number of, to call again. */
export function LastSeen({ userId }: { userId: string | null }) {
  const { page } = useRevealedList(userId);
  const rows = page?.rows.slice(0, 2) ?? [];
  if (rows.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle title="Last ones you saw" onAction={() => router.push('/revealed')} />
      <RowCard>
        {rows.map(({ id, title, kind, phones, revealedAt }) => (
          <IconRow
            key={id}
            icon={kind === 'Business' ? 'wrench' : 'home'}
            title={title}
            detail={`${kind}, seen ${dayWords(revealedAt, new Date()).replace(/^(To|Yester)day$/, (day) => day.toLowerCase())}`}
          >
            {phones[0] ? (
              <Button
                label="Call"
                accessibilityLabel={`Call ${title}`}
                variant="soft"
                size="pill"
                onPress={() => void Linking.openURL(`tel:${phones[0]}`)}
              />
            ) : null}
          </IconRow>
        ))}
      </RowCard>
    </View>
  );
}

const STEPS = [
  { title: `Open ${STORE_NAME}`, detail: 'Fix payment takes you there' },
  { title: 'Change how you pay', detail: 'Or add money to the one you use' },
  { title: 'Come back here', detail: 'Premium starts again once it is paid' },
];

/** Under a plan whose payment failed. */
export function OnHoldHelp({ free, onCheck, isChecking }: { free: number; onCheck: () => void; isChecking: boolean }) {
  const c = useColors();
  return (
    <>
      <View style={styles.section}>
        <SectionTitle title="How to fix it" />
        <RowCard>
          {STEPS.map(({ title, detail }, index) => (
            <View key={title} accessible style={styles.step}>
              <View style={[styles.number, { backgroundColor: c.tint }]}>
                <Text style={[textStyles.label, { color: c.ink }]} maxFontSizeMultiplier={1.3}>
                  {index + 1}
                </Text>
              </View>
              <View style={styles.what}>
                <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
                <Text style={[textStyles.note, { color: c.muted }]}>{detail}</Text>
              </View>
            </View>
          ))}
        </RowCard>
      </View>
      <View style={styles.section}>
        <SectionTitle title="Until then" />
        <RowCard>
          <IconRow icon="phone" title={`${free} numbers a month`} detail="The same as a free account" />
          <IconRow icon="check" title="Numbers you have seen stay" detail="Call them any time" />
          <IconRow icon="heart" title="Saved homes are safe" detail="Your searches too" />
        </RowCard>
        <NoteCard icon="refresh" message="Already fixed it?" tone="plain">
          <TextLink label={isChecking ? 'Checking…' : 'Check again'} onPress={onCheck} isDisabled={isChecking} isAtEnd />
        </NoteCard>
        <NoteCard icon="help" message="Money taken but still on hold?" tone="plain">
          <TextLink label="Get help" onPress={() => router.push('/support')} isAtEnd />
        </NoteCard>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 20, gap: 10 },
  money: { marginTop: 20 },
  table: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.card, borderCurve: 'continuous' },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  line: { borderTopWidth: 1 },
  what: { flex: 1, minWidth: 0 },
  cell: { textAlign: 'center' },
  premium: { alignItems: 'center', textAlign: 'center' },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, overflow: 'hidden' },
  lines: { gap: 14 },
  step: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  number: { width: 30, height: 30, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
