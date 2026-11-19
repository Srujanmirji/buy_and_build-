import { router } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HomeHero } from '@/features/home/HomeHero';
import { MarketplaceCards } from '@/features/home/MarketplaceCards';
import { Icon } from '@/features/ui/Icon';
import { useSession } from '@/lib/sessionContext';
import { colors, fonts, radius } from '@/lib/theme';

const LOGO = require('../../../../assets/home/logo-mark.png');

/**
 * The front door, laid out as the website's home: the brand bar, the promise
 * and the search, then the three marketplaces. Signed in, the two things only
 * an account can do sit between them.
 */
export default function Home() {
  const { user, isRestoring } = useSession();
  const insets = useSafeAreaInsets();

  return (
    // Content stops at the status bar instead of scrolling under the clock.
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.page}>
        <View style={styles.bar}>
          <View style={styles.brand}>
            {/* The mark is white; the website sets it on an orange tile. */}
            <View style={styles.logoTile}>
              <Image source={LOGO} style={styles.logo} accessibilityIgnoresInvertColors />
            </View>
            <Text style={styles.brandName}>Buy N Build</Text>
          </View>
          {isRestoring ? null : (
            <Pressable
              onPress={() => router.push(user ? '/account' : '/auth')}
              style={({ pressed }) => [styles.account, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={user ? 'Your account' : 'Sign in'}
            >
              <Icon name="user" size={22} color={colors.ink} />
              {user ? null : <Text style={styles.accountText}>Sign in</Text>}
            </Pressable>
          )}
        </View>

        <HomeHero />

        {/* Orders and posting need an account, so they appear once there is one. */}
        {user ? (
          <View style={styles.yours}>
            <QuickLink label="Your orders" to="/orders" />
            <QuickLink label="List a property or service" to="/sell" />
          </View>
        ) : null}

        <Text style={styles.section} accessibilityRole="header">
          One place to buy, build and find help
        </Text>
        <MarketplaceCards />
      </ScrollView>
    </View>
  );
}

function QuickLink({ label, to }: { label: string; to: '/orders' | '/sell' }) {
  return (
    <Pressable
      onPress={() => router.push(to)}
      style={({ pressed }) => [styles.quick, pressed && styles.quickPressed]}
      accessibilityRole="link"
    >
      <Text style={styles.quickText}>{label}</Text>
      <Icon name="arrow" size={18} color={colors.actionText} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  page: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 40, gap: 20 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoTile: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: colors.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: { width: 30, height: 30 },
  brandName: { fontSize: 20, fontFamily: fonts.heading, color: colors.ink, letterSpacing: -0.4 },
  account: {
    minHeight: 44,
    minWidth: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pressed: { opacity: 0.6 },
  accountText: { fontSize: 14, fontFamily: fonts.semibold, color: colors.ink },
  yours: { gap: 10 },
  quick: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.control,
    backgroundColor: colors.surface,
  },
  quickPressed: { backgroundColor: colors.actionPale },
  quickText: { fontSize: 15, fontFamily: fonts.semibold, color: colors.ink },
  section: {
    fontSize: 24,
    lineHeight: 30,
    fontFamily: fonts.heading,
    color: colors.ink,
    letterSpacing: -0.4,
    marginTop: 8,
  },
});
