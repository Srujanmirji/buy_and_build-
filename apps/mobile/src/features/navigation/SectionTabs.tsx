import { useEffect, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useCart } from '@/features/cart/cartStore';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { useColors } from '@/lib/useColors';
import { fonts, textStyles } from '@/lib/theme';
import { isTabShown, type SectionId } from './sections';

/** Android only: iPhone sizes its own tab labels. */
const LABEL_SIZE = process.env.EXPO_OS === 'android' ? textStyles.tab.fontSize : undefined;
const SETTLE_MS = 300;
/** Shortest side of the open iPhone Duo is above this; every other iPhone is well below. */
const LARGE_SCREEN_MIN = 600;

/**
 * The design's own icons for Android, which tints them. White on clear, drawn
 * from the paths in ui/Icon.tsx: redraw them if a path there changes.
 */
const ICONS = {
  home: require('../../../assets/tabs/home.png'),
  search: require('../../../assets/tabs/search.png'),
  tag: require('../../../assets/tabs/tag.png'),
  heart: require('../../../assets/tabs/heart.png'),
  user: require('../../../assets/tabs/user.png'),
  grid: require('../../../assets/tabs/grid.png'),
  star: require('../../../assets/tabs/star.png'),
} as const;

/**
 * Each section's tabs (DESIGN.md, Navigation). `name` is the route group the
 * tab's stack lives in. Icons: SF Symbols on iPhone, the design's own on
 * Android. Cart and Orders are not in the design and use Material Symbols.
 */
const TABS = {
  properties: [
    { name: '(home)', label: 'Home', sf: 'house', sfOn: 'house.fill', png: ICONS.home },
    { name: '(search)', label: 'Search', sf: 'magnifyingglass', sfOn: 'magnifyingglass', png: ICONS.search },
    { name: '(sell)', label: 'Sell', sf: 'tag', sfOn: 'tag.fill', png: ICONS.tag },
    { name: '(saved)', label: 'Saved', sf: 'heart', sfOn: 'heart.fill', png: ICONS.heart },
    { name: '(account)', label: 'Account', sf: 'person.crop.circle', sfOn: 'person.crop.circle.fill', png: ICONS.user },
  ],
  materials: [
    { name: '(shop)', label: 'Home', sf: 'house', sfOn: 'house.fill', png: ICONS.home },
    { name: '(categories)', label: 'Categories', sf: 'square.grid.2x2', sfOn: 'square.grid.2x2.fill', png: ICONS.grid },
    { name: '(cart)', label: 'Cart', sf: 'cart', sfOn: 'cart.fill', md: 'shopping_cart' },
    { name: '(orders)', label: 'Orders', sf: 'shippingbox', sfOn: 'shippingbox.fill', md: 'package_2' },
    { name: '(account)', label: 'Account', sf: 'person.crop.circle', sfOn: 'person.crop.circle.fill', png: ICONS.user },
  ],
  services: [
    { name: '(pros)', label: 'Home', sf: 'house', sfOn: 'house.fill', png: ICONS.home },
    { name: '(find)', label: 'Search', sf: 'magnifyingglass', sfOn: 'magnifyingglass', png: ICONS.search },
    { name: '(interests)', label: 'Interests', sf: 'star', sfOn: 'star.fill', png: ICONS.star },
    { name: '(account)', label: 'Account', sf: 'person.crop.circle', sfOn: 'person.crop.circle.fill', png: ICONS.user },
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
 * is the Material 3 navigation bar in the page's own colour.
 */
export function SectionTabs({ section }: { section: SectionId }) {
  const c = useColors();
  const { count } = useCart();
  const isSettling = useTabBarSettling();

  return (
    <NativeTabs
      // Selected is white on a grey pill; orange is only for the main button (DESIGN.md).
      tintColor={c.ink}
      iconColor={{ default: c.muted, selected: c.ink }}
      labelStyle={{
        default: { fontFamily: fonts.medium, fontSize: LABEL_SIZE, color: c.muted },
        selected: { fontFamily: fonts.semibold, fontSize: LABEL_SIZE, color: c.ink },
      }}
      backgroundColor={process.env.EXPO_OS === 'android' ? c.page : undefined}
      indicatorColor={c.raised}
      // Android hides the names of the other tabs when there are more than three.
      labelVisibilityMode="labeled"
      rippleColor={c.raised}
      badgeBackgroundColor={c.ink}
      badgeTextColor={c.onInk}
      hidden={isSettling}
    >
      {/* A hidden tab is not a route: links to its screens are gated too. */}
      {TABS[section]
        .filter((tab) => isTabShown(tab.name, { isOrdering: MATERIALS_ORDERING }))
        .map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          {/* Android prefers `md` over `src` when given both, so each tab gives one. */}
          {'png' in tab ? (
            <NativeTabs.Trigger.Icon sf={{ default: tab.sf, selected: tab.sfOn }} src={tab.png} />
          ) : (
            <NativeTabs.Trigger.Icon sf={{ default: tab.sf, selected: tab.sfOn }} md={tab.md} />
          )}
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
