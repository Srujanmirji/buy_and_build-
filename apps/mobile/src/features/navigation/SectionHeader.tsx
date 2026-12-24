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
  /** False on a plain page (offline, loading): grey controls, and it pads itself for the status bar and sides. */
  isOnPhoto?: boolean;
}

/**
 * The top of each section's home (SPEC 4.1): place, bell, and the Properties |
 * Materials | Services switch. Over a photo it goes in `PhotoHero`'s `top`.
 * The bell and its unread count need nothing from the screen.
 */
export function SectionHeader({
  section,
  place,
  onPickPlace,
  placeHint = 'Choose another city',
  isOnPhoto = true,
}: SectionHeaderProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { user } = useSession();
  const unread = useUnreadCount(user?.id ?? null);
  // iPhone already insets a scroll view below the status bar.
  const statusBar = process.env.EXPO_OS === 'ios' ? 0 : insets.top;
  const plain = {
    paddingTop: statusBar + 8,
    paddingLeft: pageEdge + insets.left,
    paddingRight: pageEdge + insets.right,
  };

  return (
    <View style={[styles.header, !isOnPhoto && plain]}>
      <View style={styles.row}>
        {place ? (
          <Pressable
            onPress={onPickPlace}
            accessibilityRole="button"
            accessibilityLabel={`Location, ${place}`}
            accessibilityHint={placeHint}
            style={({ pressed }) => [styles.place, pressed && styles.pressed]}
          >
            <Text style={[textStyles.heading, styles.shrink, { color: c.ink }]}>{place}</Text>
            <Icon name="chevronDown" size={20} color={c.ink} />
          </Pressable>
        ) : (
          <View style={styles.shrink} />
        )}
        <View>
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
            variant={isOnPhoto ? 'onPhoto' : 'onPage'}
          />
          {unread > 0 ? (
            <View
              style={[styles.badge, { backgroundColor: c.ink }]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Text style={[textStyles.captionRow, { color: c.onInk }]} maxFontSizeMultiplier={1.3}>
                {unread > BADGE_MAX ? `${BADGE_MAX}+` : unread}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      <SectionSwitch current={section} isOnPhoto={isOnPhoto} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: 12 },
  row: { minHeight: minTouch, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  place: { flexShrink: 1, minHeight: minTouch, flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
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
