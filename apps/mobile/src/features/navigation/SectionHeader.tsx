import { router } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SectionSwitch } from '@/features/navigation/SectionSwitch';
import { useUnreadCount } from '@/features/notifications/useNotifications';
import { HeaderStatusBar } from '@/features/ui/HeaderStatusBar';
import { Icon } from '@/features/ui/Icon';
import { HeaderButton } from '@/features/ui/ScreenHeader';
import { useSession } from '@/lib/sessionContext';
import { minTouch, pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { notificationsPath, SECTION_HOME, type SectionId } from './sections';

const LOGO = require('../../../assets/pictures/logo-white.png') as number;
/** Over the place, as each section asks for it. */
const PLACE_TITLE: Record<SectionId, string> = { properties: 'Looking in', materials: 'Your site', services: 'Your home' };
/** More than this reads as "99+": the badge stays one small shape. */
const BADGE_MAX = 99;

export interface SectionHeaderProps {
  section: SectionId;
  /** "Hubballi", or "Near 580020". Null while it loads or when there is no place to choose. */
  place: string | null;
  onPickPlace: () => void;
  /** What choosing does: "Choose another city", "Change your pincode". */
  placeHint?: string;
}

/**
 * The top of each section's home, in its colour: logo, place, bell, and the three
 * picture tabs. Put it edge to edge as the first thing in the screen's scroll view (which on iPhone
 * insets itself below the status bar); the page's own ground starts right under it.
 */
export function SectionHeader({
  section,
  place,
  onPickPlace,
  placeHint = 'Choose another city',
}: SectionHeaderProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { user } = useSession();
  const unread = useUnreadCount(user?.id ?? null);
  // iPhone already insets a scroll view below the status bar.
  const isIos = process.env.EXPO_OS === 'ios';
  const statusBar = isIos ? 0 : insets.top;
  // So there the colour has to reach up over it, and further, for a pull down.
  const bleed = isIos ? insets.top + 600 : 0;

  return (
    <View
      style={{
        backgroundColor: c.header,
        marginTop: -bleed,
        paddingTop: statusBar + bleed + 8,
        paddingLeft: pageEdge + insets.left,
        paddingRight: pageEdge + insets.right,
      }}
    >
      <HeaderStatusBar />
      <View style={styles.row}>
        <Image source={LOGO} style={styles.logo} accessibilityLabel="Buy N Build" />
        {place ? (
          <Pressable
            onPress={onPickPlace}
            accessibilityRole="button"
            accessibilityLabel={`Location, ${place}`}
            accessibilityHint={placeHint}
            style={({ pressed }) => [styles.place, pressed && styles.pressed]}
          >
            <Text style={[textStyles.note, { color: c.onHeader }]}>{PLACE_TITLE[section]}</Text>
            <View style={styles.placeName}>
              <Text style={[textStyles.rowTitle, styles.placeWords, { color: c.onHeader }]}>{place}</Text>
              <Icon name="chevronDown" size={18} color={c.onHeader} />
            </View>
          </Pressable>
        ) : (
          <View style={styles.shrink} />
        )}
        <View style={styles.bell}>
          <HeaderButton
            icon="bell"
            label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
            // With its anchor, so Back from the inbox is Account even if that tab was never opened.
            // Signed out: sign in, then back to this section's home, not the inbox (DESIGN.md log, 2026-12-06).
            onPress={() =>
              user
                ? router.push(notificationsPath(section), { withAnchor: true })
                : router.push(`/auth?next=${encodeURIComponent(SECTION_HOME[section])}`)
            }
          />
          {unread > 0 ? (
            <View
              style={[styles.badge, { backgroundColor: c.ink }]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Text style={[textStyles.caption, { color: c.onInk }]} maxFontSizeMultiplier={1.3}>
                {unread > BADGE_MAX ? `${BADGE_MAX}+` : unread}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      <SectionSwitch current={section} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  logo: { width: 88, height: 39 },
  place: { flex: 1, minWidth: 0, minHeight: minTouch, justifyContent: 'center' },
  placeName: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  placeWords: { flexShrink: 1 },
  shrink: { flex: 1 },
  // The bell's own space around its drawing, taken back so the drawing lines up with the edge.
  bell: { marginRight: -12 },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 20,
    minHeight: 20,
    paddingHorizontal: 5,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  pressed: { opacity: 0.75 },
});
