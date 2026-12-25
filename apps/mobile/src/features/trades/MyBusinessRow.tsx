import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { OwnProvider } from '@buybuild/contracts/types';
import { ActionMenu } from '@/features/ui/ActionMenu';
import { useColors } from '@/lib/useColors';
import { minTouch, textStyles } from '@/lib/theme';
import {
  BUSINESS_ACTION_LABEL,
  businessActions,
  businessPageLabel,
  businessStatus,
} from './myBusinesses';
import { tradeLabel } from './providerDisplay';
import { useBusinessMenu } from './useBusinessMenu';

/**
 * One of the owner's businesses on the Sell hub: its true status, our team's
 * reason when they paused it, and a ⋯ menu with what the API allows from
 * there. A tap opens Your business, where it can be edited or looked at.
 */
export function MyBusinessRow({ business }: { business: OwnProvider }) {
  const c = useColors();
  const menu = useBusinessMenu(business);
  const status = businessStatus(business);
  const summary = `${business.businessName}, ${tradeLabel(business.category)}, ${status.label}`;

  // The pages first, so the one that cannot be undone stays last.
  const menuItems = [
    ...menu.pages.map((page) => ({
      label: businessPageLabel(page, business.isVerified),
      isDestructive: false,
      onPress: () => menu.open(page),
    })),
    ...businessActions(business.status).map((each) => ({
      label: BUSINESS_ACTION_LABEL[each],
      isDestructive: each === 'unlist',
      onPress: () => menu.run(each),
    })),
  ];

  const isLive = business.status === 'published';
  const hasMenu = menuItems.length > 0;

  return (
    <View>
      <Pressable
        onPress={() => router.push('/sell/business')}
        accessibilityRole="button"
        accessibilityLabel={isLive ? summary : `${summary}. ${status.note}`}
        accessibilityHint="Opens Your business"
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <Text style={[textStyles.heading, hasMenu && styles.besideMenu, { color: c.ink }]}>
          {business.businessName}
        </Text>
        <Text style={[textStyles.body, styles.line, { color: c.muted }]}>
          {tradeLabel(business.category)}
        </Text>
        <Text
          style={[
            textStyles.label,
            styles.line,
            { color: status.tone === 'error' ? c.danger : c.ink },
          ]}
        >
          {status.label}
        </Text>
        {isLive ? null : (
          <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>{status.note}</Text>
        )}
      </Pressable>
      {hasMenu ? (
        <View style={styles.menu}>
          <ActionMenu
            title={business.businessName}
            accessibilityLabel={`Actions for ${business.businessName}`}
            items={menuItems}
            isDisabled={menu.isBusy}
          />
        </View>
      ) : null}
      {menu.sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  main: { minHeight: minTouch },
  line: { marginTop: 2 },
  note: { marginTop: 8 },
  besideMenu: { paddingRight: 40 },
  // As on a listing's row: the button's padding runs into the page margin.
  menu: { position: 'absolute', top: -11, right: -12 },
  pressed: { opacity: 0.75 },
});
