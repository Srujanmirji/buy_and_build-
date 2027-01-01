import { useEffect, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useCart } from '@/features/cart/cartStore';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { useMaterialList } from '@/features/marketplace/useMaterialList';
import { useColors } from '@/lib/useColors';
import { fonts, textStyles } from '@/lib/theme';
import type { SectionId } from './sections';
import { visibleTabs } from './tabs';

/** Android only: iPhone sizes its own tab labels. */
const LABEL_SIZE = process.env.EXPO_OS === 'android' ? textStyles.tab.fontSize : undefined;
const SETTLE_MS = 300;
/** Shortest side of the open iPhone Duo is above this; every other iPhone is well below. */
const LARGE_SCREEN_MIN = 600;

/**
 * SF Symbols on iPhone, the design's own icons on Android, which tints them:
 * white on clear, drawn from the paths in ui/Icon.tsx. Redraw them if a path
 * there changes. Cart and Orders are not in the design and use Material Symbols.
 */
const SYSTEM_ICONS = {
  '(home)': { sf: 'house', sfOn: 'house.fill', png: require('../../../assets/tabs/home.png') },
  '(shop)': { sf: 'house', sfOn: 'house.fill', png: require('../../../assets/tabs/home.png') },
  '(pros)': { sf: 'house', sfOn: 'house.fill', png: require('../../../assets/tabs/home.png') },
  '(search)': { sf: 'magnifyingglass', sfOn: 'magnifyingglass', png: require('../../../assets/tabs/search.png') },
  '(find)': { sf: 'magnifyingglass', sfOn: 'magnifyingglass', png: require('../../../assets/tabs/search.png') },
  '(sell)': { sf: 'tag', sfOn: 'tag.fill', png: require('../../../assets/tabs/tag.png') },
  '(saved)': { sf: 'heart', sfOn: 'heart.fill', png: require('../../../assets/tabs/heart.png') },
  '(interests)': { sf: 'heart', sfOn: 'heart.fill', png: require('../../../assets/tabs/heart.png') },
  '(account)': { sf: 'person.crop.circle', sfOn: 'person.crop.circle.fill', png: require('../../../assets/tabs/user.png') },
  '(categories)': { sf: 'square.grid.2x2', sfOn: 'square.grid.2x2.fill', png: require('../../../assets/tabs/grid.png') },
  '(cart)': { sf: 'cart', sfOn: 'cart.fill', md: 'shopping_cart' },
  '(list)': { sf: 'list.bullet', sfOn: 'list.bullet', md: 'list_alt' },
  '(orders)': { sf: 'shippingbox', sfOn: 'shippingbox.fill', md: 'package_2' },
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
 * The phone's own tab bar for one section, kept behind `USE_SYSTEM_TAB_BAR`: on
 * iPhone, iOS draws it as Liquid Glass itself, so nothing here paints a
 * background. On Android it is the Material 3 bar in the page's own colour.
 */
export function SectionTabsNative({ section }: { section: SectionId }) {
  const c = useColors();
  const { count } = useCart();
  const { list } = useMaterialList();
  const badges: Record<string, number> = { '(cart)': count, '(list)': list.items.length };
  const isSettling = useTabBarSettling();

  return (
    <NativeTabs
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
      {visibleTabs(section, { isOrdering: MATERIALS_ORDERING }).map((tab) => {
        const icon = SYSTEM_ICONS[tab.name as keyof typeof SYSTEM_ICONS];
        return (
          <NativeTabs.Trigger key={tab.name} name={tab.name}>
            {/* Android prefers `md` over `src` when given both, so each tab gives one. */}
            {'png' in icon ? (
              <NativeTabs.Trigger.Icon sf={{ default: icon.sf, selected: icon.sfOn }} src={icon.png} />
            ) : (
              <NativeTabs.Trigger.Icon sf={{ default: icon.sf, selected: icon.sfOn }} md={icon.md} />
            )}
            <NativeTabs.Trigger.Label>{tab.label}</NativeTabs.Trigger.Label>
            {/* Left out at zero: in Expo Go on iOS 26, `hidden` still drew a "0". */}
            {(badges[tab.name] ?? 0) > 0 ? (
              <NativeTabs.Trigger.Badge>{String(badges[tab.name])}</NativeTabs.Trigger.Badge>
            ) : null}
          </NativeTabs.Trigger>
        );
      })}
    </NativeTabs>
  );
}
