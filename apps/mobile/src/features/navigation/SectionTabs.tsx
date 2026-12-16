import { useEffect, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useCart } from '@/features/cart/cartStore';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { fonts } from '@/lib/theme';
import { isTabShown, type SectionId } from './sections';

const SETTLE_MS = 300;
/** Shortest side of the open iPhone Duo is above this; every other iPhone is well below. */
const LARGE_SCREEN_MIN = 600;

/**
 * Each section's tabs (DESIGN.md, Navigation). `name` is the route group the
 * tab's stack lives in. Icons: SF Symbols on iPhone, Material Symbols on
 * Android (DESIGN-AUDIT.md, Icons); `house.badge.plus` does not exist, so
 * Sell uses `tag` (logged in DESIGN.md).
 */
const TABS = {
  properties: [
    { name: '(home)', label: 'Home', sf: 'house', sfOn: 'house.fill', md: 'home' },
    { name: '(search)', label: 'Search', sf: 'magnifyingglass', sfOn: 'magnifyingglass', md: 'search' },
    { name: '(sell)', label: 'Sell', sf: 'tag', sfOn: 'tag.fill', md: 'add_home' },
    { name: '(saved)', label: 'Saved', sf: 'heart', sfOn: 'heart.fill', md: 'favorite' },
    { name: '(account)', label: 'Account', sf: 'person.crop.circle', sfOn: 'person.crop.circle.fill', md: 'account_circle' },
  ],
  materials: [
    { name: '(shop)', label: 'Home', sf: 'house', sfOn: 'house.fill', md: 'home' },
    { name: '(categories)', label: 'Categories', sf: 'square.grid.2x2', sfOn: 'square.grid.2x2.fill', md: 'grid_view' },
    { name: '(cart)', label: 'Cart', sf: 'cart', sfOn: 'cart.fill', md: 'shopping_cart' },
    { name: '(orders)', label: 'Orders', sf: 'shippingbox', sfOn: 'shippingbox.fill', md: 'package_2' },
    { name: '(account)', label: 'Account', sf: 'person.crop.circle', sfOn: 'person.crop.circle.fill', md: 'account_circle' },
  ],
  services: [
    { name: '(pros)', label: 'Home', sf: 'house', sfOn: 'house.fill', md: 'home' },
    { name: '(find)', label: 'Search', sf: 'magnifyingglass', sfOn: 'magnifyingglass', md: 'search' },
    { name: '(interests)', label: 'Interests', sf: 'star', sfOn: 'star.fill', md: 'star' },
    { name: '(account)', label: 'Account', sf: 'person.crop.circle', sfOn: 'person.crop.circle.fill', md: 'account_circle' },
  ],
} as const;

/**
 * Launched on an already open iPhone Duo, iOS draws no tab bar until something
 * makes it lay the bar out again. Hiding it for the first moment does that,
 * and only there: on an ordinary iPhone the bar must not pop in late.
 */
function useTabBarSettling(): boolean {
  const { width, height } = useWindowDimensions();
  const [isSettling, setSettling] = useState(
    process.env.EXPO_OS === 'ios' && Math.min(width, height) >= LARGE_SCREEN_MIN,
  );
  useEffect(() => {
    const timer = setTimeout(() => setSettling(false), SETTLE_MS);
    return () => clearTimeout(timer);
  }, []);
  return isSettling;
}

/**
 * The system tab bar for one section: on iPhone, iOS draws it as Liquid
 * Glass itself, so nothing here paints a background or a blur. On Android it
 * is the Material 3 navigation bar on the warm-grey surface.
 */
export function SectionTabs({ section }: { section: SectionId }) {
  const c = useColors();
  const { count } = useCart();
  const { user, isRestoring } = useSession();
  const isSettling = useTabBarSettling();

  return (
    <NativeTabs
      // Selected: ink label, orange icon (DESIGN.md). The orange is the text
      // shade, because the fill orange is under 3:1 on the glass.
      tintColor={c.actionText}
      iconColor={{ default: c.muted, selected: c.actionText }}
      labelStyle={{
        default: { fontFamily: fonts.medium, color: c.muted },
        selected: { fontFamily: fonts.semibold, color: c.ink },
      }}
      backgroundColor={process.env.EXPO_OS === 'android' ? c.surfaceDim : undefined}
      indicatorColor={c.indicator}
      rippleColor={c.actionPale}
      badgeBackgroundColor={c.action}
      badgeTextColor={c.onAction}
      hidden={isSettling}
    >
      {/* While materials take enquiries: no Cart, and Orders only when signed
          in (for orders placed before), so a visitor isn't sent to sign-in.
          Orders also stays while the session restores: a hidden tab is not a
          route, and an order push tapped on a cold start would go nowhere. */}
      {TABS[section]
        .filter((tab) => isTabShown(tab.name, { isOrdering: MATERIALS_ORDERING, isSignedIn: isRestoring || user != null }))
        .map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Icon sf={{ default: tab.sf, selected: tab.sfOn }} md={tab.md} />
          <NativeTabs.Trigger.Label>{tab.label}</NativeTabs.Trigger.Label>
          {/* Left out at zero: in Expo Go on iOS 26, `hidden` still drew a "0". */}
          {tab.name === '(cart)' && count > 0 ? (
            <NativeTabs.Trigger.Badge>{String(count)}</NativeTabs.Trigger.Badge>
          ) : null}
        </NativeTabs.Trigger>
        ))}
    </NativeTabs>
  );
}
