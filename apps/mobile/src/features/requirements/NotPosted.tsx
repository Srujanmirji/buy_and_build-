import { router } from 'expo-router';
import {
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type RefreshControlProps,
} from 'react-native';
import { NoteCard } from '@/features/estate/NoteCard';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { PICTURES } from '@/features/ui/pictures';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const HOUSE_SHAPE = 900 / 499;

const ASKED: { icon: IconName; title: string; note: string }[] = [
  { icon: 'home', title: 'What kind', note: 'Flat, house, plot' },
  { icon: 'pin', title: 'Where', note: 'City and areas' },
  { icon: 'rupee', title: 'How much', note: 'Your budget' },
  { icon: 'bed', title: 'How big', note: 'Bedrooms and size' },
];

/** Nothing posted yet (board RequirementsEmpty): what it is for, and the four things it asks. */
export function NotPosted({
  refresh,
}: {
  refresh: React.ReactElement<RefreshControlProps, typeof RefreshControl>;
}) {
  const c = useColors();

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <ScrollView
        style={styles.screen}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.page}
        refreshControl={refresh}
      >
        <ScreenHeader leading="back" title="My requirements" />
        <View style={styles.edges}>
          <View style={[styles.hero, { backgroundColor: c.tintStrong }]}>
            <Text style={[textStyles.headline, { color: c.ink }]} accessibilityRole="header">
              Tell us once, let homes come to you
            </Text>
            <Text style={[textStyles.body, { color: c.ink }]}>
              Owners, agents and builders will write to you.
            </Text>
            {PICTURES.houseCut === null ? null : (
              <Image
                source={PICTURES.houseCut}
                style={styles.house}
                accessibilityElementsHidden
                importantForAccessibility="no"
              />
            )}
          </View>
          <SectionTitle title="What we ask you" />
          <View style={styles.grid}>
            {ASKED.map(({ icon, title, note }) => (
              <View key={title} style={[styles.tile, { backgroundColor: c.page }]} accessible>
                <View style={[styles.circle, { backgroundColor: c.tint }]}>
                  <Icon name={icon} size={22} color={c.ink} />
                </View>
                <View>
                  <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
                  <Text style={[textStyles.note, { color: c.muted }]}>{note}</Text>
                </View>
              </View>
            ))}
          </View>
          <NoteCard
            icon="lock"
            title="Your number stays private"
            message="They see it only if you choose to share it, or when you answer them."
          />
        </View>
      </ScrollView>
      <StatusBarCover />
      <StickyAction>
        <Button label="Post your need" onPress={() => router.push('/requirements/form')} />
      </StickyAction>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 24 },
  edges: { paddingTop: 12, paddingHorizontal: pageEdge, gap: 12 },
  hero: {
    padding: 20,
    paddingBottom: 0,
    gap: 8,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  // height: undefined, or Image keeps the file's own height and ignores the ratio.
  house: { alignSelf: 'center', width: '96%', height: undefined, aspectRatio: HOUSE_SHAPE },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  // Two across; large text lets one take the row.
  tile: {
    flexGrow: 1,
    flexBasis: 140,
    minHeight: 104,
    justifyContent: 'space-between',
    gap: 10,
    padding: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  circle: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
