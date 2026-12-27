import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { IconRow } from '@/features/estate/IconRow';
import { useCanApply } from '@/features/professional/useCanApply';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { RequirementsPage } from './RequirementsPage';

/** The board for someone it is not open to yet (board BoardLocked): what it takes, and what they can do now. */
export function LockedBoard() {
  const c = useColors();
  const canApply = useCanApply();
  const card = [styles.card, { backgroundColor: c.page }];

  return (
    <RequirementsPage
      title="Buyer requirements"
      foot={<Button label="Post a property" onPress={() => router.push('/sell/property')} />}
    >
      <View style={styles.edges}>
        <View style={[styles.banner, { backgroundColor: c.tintStrong }]}>
          <View style={[styles.lock, { backgroundColor: c.page }]}>
            <Icon name="lock" size={30} color={c.ink} />
          </View>
          <View style={styles.words}>
            <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
              Not open to you yet
            </Text>
            <Text style={[textStyles.body, { color: c.ink }]}>
              This board opens for owners, agents and builders our team has checked.
            </Text>
          </View>
        </View>
        <SectionTitle title="Two ways to open it" />
        <View style={card}>
          <Way
            icon="home"
            title="You own a home"
            words="Post it. When our team has checked it and it is live, the board opens."
          />
          <Text style={[textStyles.note, styles.or, { color: c.muted }]}>or</Text>
          <Way
            icon="people"
            title="You are an agent or builder"
            words="Apply once with your papers. When we say yes, the board opens."
          >
            {canApply ? (
              <Button
                label="Apply now"
                variant="soft"
                size="small"
                onPress={() => router.push('/become-pro')}
              />
            ) : null}
          </Way>
        </View>
        <SectionTitle title="Looking for a home yourself?" />
        <View style={[card, styles.rows]}>
          <IconRow
            icon="pencil"
            title="Post your need"
            note="Owners and agents will write to you"
            onPress={() => router.push('/requirements/form')}
          />
          {/* Answers already given stay open to someone the board has closed to. */}
          <IconRow
            icon="message"
            title="Buyers who answered you"
            note="Their names and numbers"
            onPress={() => router.push('/requirements/answers')}
          />
        </View>
      </View>
    </RequirementsPage>
  );
}

function Way({
  icon,
  title,
  words,
  children,
}: {
  icon: IconName;
  title: string;
  words: string;
  children?: ReactNode;
}) {
  const c = useColors();
  return (
    <View style={styles.way}>
      <View style={[styles.circle, { backgroundColor: c.tint }]}>
        <Icon name={icon} size={21} color={c.ink} />
      </View>
      <View style={[styles.words, styles.wayWords]}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
        <Text style={[textStyles.body, { color: c.muted }]}>{words}</Text>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  edges: { paddingTop: 12, paddingHorizontal: pageEdge, gap: 12 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 18,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  lock: {
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1, gap: 4 },
  card: { padding: 14, gap: 10, borderRadius: radius.card, borderCurve: 'continuous' },
  rows: { paddingVertical: 4, gap: 0 },
  way: { flexDirection: 'row', gap: 12 },
  wayWords: { gap: 2 },
  circle: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  or: { textAlign: 'center' },
});
