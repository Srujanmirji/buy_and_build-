import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SectionSwitch } from '@/features/navigation/SectionSwitch';
import { useUnreadCount } from '@/features/notifications/useNotifications';
import { Icon } from '@/features/ui/Icon';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { useSession } from '@/lib/sessionContext';
import { minTouch, pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { notificationsPath, SECTION_HOME, type SectionId } from './sections';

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
 * The top of each section's home: place, bell, and the three house tabs. Put it
 * edge to edge as the first thing in the screen's scroll view (which on iPhone
 * insets itself below the status bar); the chosen section's colour starts right
 * under it. It draws no ground of its own.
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
  const statusBar = process.env.EXPO_OS === 'ios' ? 0 : insets.top;

  return (
    <View
      style={{
        paddingTop: statusBar,
        paddingLeft: pageEdge + insets.left,
        paddingRight: pageEdge + insets.right,
      }}
    >
      <View style={styles.row}>
        {place ? (
          <Pressable
            onPress={onPickPlace}
            accessibilityRole="button"
            accessibilityLabel={`Location, ${place}`}
            accessibilityHint={placeHint}
            style={({ pressed }) => [styles.place, pressed && styles.pressed]}
          >
            <Icon name="pin" size={22} color={c.ink} />
            <Text style={[textStyles.rowTitle, styles.shrink, { color: c.ink }]}>{place}</Text>
            <Icon name="chevronDown" size={18} color={c.ink} />
          </Pressable>
        ) : (
          <View style={styles.shrink} />
        )}
        <View style={styles.bell}>
          <RoundIconButton
            icon="bell"
            label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
            // With its anchor, so Back from the inbox is Account even if that tab was never opened.
            // Signed out: sign in, then back to this section's home, not the inbox (DESIGN.md log, 2026-12-06).
            onPress={() =>
              user
                ? router.push(notificationsPath(section), { withAnchor: true })
                : router.push(`/auth?next=${encodeURIComponent(SECTION_HOME[section])}`)
            }
            variant="plain"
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
  place: { flexShrink: 1, minHeight: minTouch, flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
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
