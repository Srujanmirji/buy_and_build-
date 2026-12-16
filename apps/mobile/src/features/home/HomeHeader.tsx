import { useState } from 'react';
import { Image, ImageBackground, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/features/ui/Icon';
import { useColors } from '@/lib/useColors';
import { fonts, minTouch, radius, textStyles } from '@/lib/theme';

const HERO = require('../../../assets/home/hero.jpg');
const LOGO = require('../../../assets/home/logo-mark.png');

/** White on the photo is only legible through this scrim (DESIGN.md, Tokens: 5.3:1 or better). */
const SCRIM = 'linear-gradient(rgba(6, 18, 26, 0.62), rgba(6, 18, 26, 0.40) 42%, rgba(6, 18, 26, 0.74))';
const HERO_MIN_HEIGHT = 372;
const SEARCH_HEIGHT = 52;
const EDGE = 16;
/**
 * The headline grows with text size, but no further than iOS lets its own
 * Large Title grow (34 to 58 pt at the largest size, about 1.7x). Unlimited,
 * it reaches 100 pt and pushes search off the first screen.
 */
const DISPLAY_MAX_SCALE = 1.7;

export interface HomeHeaderProps {
  /** Null while cities load, or when no city has enough listings yet. */
  cityName: string | null;
  onPickCity: () => void;
  onSearch: (words: string) => void;
  /** Unread notifications; the bell shows a count when there are any. */
  unreadCount: number;
  onOpenNotifications: () => void;
}

/** More than this reads as "99+": the badge stays one small shape. */
const BADGE_MAX = 99;
const BELL_SIZE = 22;

/**
 * Home's photo header (screen 1): brand and place, the promise, and search.
 *
 * The bell opens Notifications (screen 20); its count is the server's unread
 * total. VoiceOver reads the count in the label, not the badge.
 * Minimum height, not a fixed one, so larger text pushes it taller.
 */
export function HomeHeader({ cityName, onPickCity, onSearch, unreadCount, onOpenNotifications }: HomeHeaderProps) {
  const c = useColors();
  const white = { color: c.white };
  const insets = useSafeAreaInsets();
  const [words, setWords] = useState('');

  return (
    // iOS insets the scroll view below the status bar; pulling the photo up by
    // that inset puts it under the clock, as the design has it. Android insets
    // nothing, so there the photo is already under the clock.
    <ImageBackground
      source={HERO}
      resizeMode="cover"
      style={[styles.hero, { marginTop: process.env.EXPO_OS === 'ios' ? -insets.top : 0 }]}
    >
      <View style={[styles.scrim, { paddingTop: insets.top + 8, paddingLeft: EDGE + insets.left, paddingRight: EDGE + insets.right }]}>
        <View style={styles.brandRow}>
          <View style={[styles.logoTile, { backgroundColor: c.orange }]}>
            {/* Decorative: "Buy N Build" beside it says the name. */}
            <Image source={LOGO} style={styles.logo} accessibilityIgnoresInvertColors />
          </View>
          <View style={styles.brandWords}>
            <Text style={[textStyles.headline, white, styles.brand]}>Buy N Build</Text>
            {cityName ? (
              <Pressable
                onPress={onPickCity}
                accessibilityRole="button"
                accessibilityLabel={`Location, ${cityName}`}
                accessibilityHint="Choose another city"
                style={styles.place}
              >
                <Text style={[textStyles.footnote, white]}>{cityName}</Text>
                <Icon name="chevronDown" size={13} color={c.white} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={onOpenNotifications}
            accessibilityRole="button"
            accessibilityLabel={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
            style={styles.bell}
          >
            <Icon name="bell" size={BELL_SIZE} color={c.white} />
            {unreadCount > 0 ? (
              <View style={[styles.badge, { backgroundColor: c.orange }]}>
                <Text style={[textStyles.caption, styles.badgeText, { color: c.onAction }]} maxFontSizeMultiplier={1.3}>
                  {unreadCount > BADGE_MAX ? `${BADGE_MAX}+` : unreadCount}
                </Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        <View style={styles.promise}>
          <Text
            style={[textStyles.display, white]}
            accessibilityRole="header"
            maxFontSizeMultiplier={DISPLAY_MAX_SCALE}
          >
            Find your place.{'\n'}Build your future.
          </Text>
          <Text style={[textStyles.subheadline, white]}>
            {cityName ? `Homes, plots and rentals across ${cityName}` : 'Homes, plots and rentals near you'}
          </Text>
        </View>

        <View style={[styles.search, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Icon name="search" size={18} color={c.muted} />
          <TextInput
            value={words}
            onChangeText={setWords}
            onSubmitEditing={() => onSearch(words.trim())}
            placeholder="Locality, project or landmark"
            placeholderTextColor={c.placeholder}
            accessibilityLabel="Search properties"
            returnKeyType="search"
            enterKeyHint="search"
            autoCorrect={false}
            style={[textStyles.subheadline, styles.input, { color: c.ink }]}
          />
        </View>
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  hero: { minHeight: HERO_MIN_HEIGHT },
  scrim: {
    flexGrow: 1,
    paddingBottom: 18,
    gap: 16,
    experimental_backgroundImage: SCRIM,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoTile: { width: 34, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 26, height: 26 },
  brandWords: { flexShrink: 1, flexGrow: 1 },
  bell: { minWidth: minTouch, minHeight: minTouch, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 4,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.bold, lineHeight: 14 },
  brand: { fontFamily: textStyles.section.fontFamily },
  place: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: minTouch, alignSelf: 'flex-start' },
  promise: { marginTop: 'auto', gap: 8 },
  search: {
    minHeight: SEARCH_HEIGHT,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
  },
  input: { flex: 1, paddingVertical: 12 },
});
