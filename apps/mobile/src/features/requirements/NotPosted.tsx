import { router } from 'expo-router';
import {
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type RefreshControlProps,
} from 'react-native';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { PICTURES } from '@/features/ui/pictures';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

const LIFT = 30;
const VILLA_SHAPE = 818 / 419;
/** The tint under the title, as drawn on a 412 wide screen: the villa stands on its floor. */
const PICTURE_HEIGHT = 342 / 412;

const ASKED: { icon: IconName; words: string }[] = [
  { icon: 'home', words: 'Kind of property' },
  { icon: 'pin', words: 'City and localities' },
  { icon: 'tag', words: 'Budget' },
  { icon: 'bed', words: 'Bedrooms' },
];

/** Nothing posted yet: the villa, what it is for, and the four things it asks. */
export function NotPosted({
  refresh,
}: {
  refresh: React.ReactElement<RefreshControlProps, typeof RefreshControl>;
}) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  // Four across breaks "Bedrooms" in the middle on a narrow phone or with larger text.
  const isTwoByTwo = width < 340 || fontScale > 1.15;
  const bottomInset = useBottomInset();

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 40 + bottomInset }}
        refreshControl={refresh}
      >
        <ScreenHeader tone="properties" leading="back" title="My requirements">
          <View
            style={[styles.picture, { height: width * PICTURE_HEIGHT }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {PICTURES.villaCut === null ? null : (
              <Image source={PICTURES.villaCut} style={styles.villa} />
            )}
          </View>
        </ScreenHeader>
        <View style={styles.edges}>
          <OverlapCard lift={LIFT}>
            <View style={styles.card}>
              <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
                You have not posted a requirement
              </Text>
              <Text style={[textStyles.body, styles.message, { color: c.ink }]}>
                Describe the home you want once, and approved agents, builders and owners answer you
                here.
              </Text>
              <Button
                label="Post what you are looking for"
                onPress={() => router.push('/requirements/form')}
              />
            </View>
          </OverlapCard>
          <View
            style={[styles.strip, isTwoByTwo && styles.wrapped, { borderColor: c.line }]}
            accessibilityLabel="What you describe"
          >
            {ASKED.map(({ icon, words }, index) => (
              <View
                key={words}
                style={[
                  styles.asked,
                  isTwoByTwo && styles.half,
                  (isTwoByTwo ? index % 2 === 1 : index > 0) && styles.ruled,
                  isTwoByTwo && index > 1 && styles.under,
                  { borderColor: c.line },
                ]}
                accessible
              >
                <Icon name={icon} size={26} color={c.ink} />
                <Text style={[textStyles.noteStrong, styles.centre, { color: c.ink }]}>
                  {words}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
      <StatusBarCover tone="properties" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  // Out to the sides of the header, and down to its floor.
  picture: { marginHorizontal: -pageEdge, marginBottom: -24, overflow: 'hidden' },
  // height: undefined, or Image keeps the file's own height and ignores the ratio.
  villa: {
    position: 'absolute',
    bottom: 0,
    right: -10,
    width: '95%',
    height: undefined,
    aspectRatio: VILLA_SHAPE,
  },
  edges: { paddingHorizontal: pageEdge },
  card: { padding: 4 },
  message: { marginTop: 8, marginBottom: 18 },
  strip: {
    marginTop: 20,
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  asked: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 6,
    paddingTop: 14,
    paddingBottom: 12,
  },
  wrapped: { flexWrap: 'wrap' },
  half: { flexBasis: '50%', flexGrow: 0 },
  ruled: { borderLeftWidth: 1 },
  under: { borderTopWidth: 1 },
  centre: { textAlign: 'center' },
});
