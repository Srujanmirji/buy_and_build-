import { router } from 'expo-router';
import { AccessibilityInfo, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import type { OwnProvider } from '@buybuild/contracts/types';
import { ActionMenu } from '@/features/ui/ActionMenu';
import { useColors } from '@/lib/useColors';
import { minTouch, textStyles } from '@/lib/theme';
import {
  BUSINESS_ACTION_LABEL,
  businessActions,
  businessStatus,
  canOpenProfile,
  chooseBusinessAction,
} from './myBusinesses';
import { tradeLabel } from './providerDisplay';
import { useBusinessAction } from './useProviders';

/**
 * One of the owner's businesses on the Sell hub: its true status, our team's
 * reason when they paused it, and a ⋯ menu with what the API allows from
 * there. Only a live business opens its public page; any other would 404.
 * Editing details stays on the website for now.
 */
export function MyBusinessRow({ business }: { business: OwnProvider }) {
  const c = useColors();
  const action = useBusinessAction();
  const status = businessStatus(business);
  const canOpen = canOpenProfile(business.status);
  const actions = businessActions(business.status);
  const summary = `${business.businessName}, ${tradeLabel(business.category)}, ${status.label}`;

  const menuItems = actions.map((each) => ({
    label: BUSINESS_ACTION_LABEL[each],
    isDestructive: each === 'unlist',
    onPress: () =>
      chooseBusinessAction(each, business, {
        alert: Alert.alert,
        announce: (message) => AccessibilityInfo.announceForAccessibility(message),
        change: (chosen) => action.mutateAsync({ listingCode: business.listingCode, action: chosen }),
      }),
  }));

  const isLive = business.status === 'published';
  const hasMenu = menuItems.length > 0;
  const body = (
    <>
      <Text style={[textStyles.heading, hasMenu && styles.besideMenu, { color: c.ink }]}>{business.businessName}</Text>
      <Text style={[textStyles.body, styles.line, { color: c.muted }]}>{tradeLabel(business.category)}</Text>
      <Text style={[textStyles.labelStrong, styles.line, { color: status.tone === 'error' ? c.danger : c.ink }]}>{status.label}</Text>
      {isLive ? null : (
        <Text style={[textStyles.caption, styles.note, { color: c.muted }]} selectable>
          {status.note}
        </Text>
      )}
    </>
  );

  return (
    <View>
      {canOpen ? (
        <Pressable
          onPress={() => router.push(`/services/${business.listingCode}`)}
          accessibilityRole="button"
          accessibilityLabel={summary}
          accessibilityHint="Opens the page customers see"
          style={({ pressed }) => [styles.main, pressed && styles.pressed]}
        >
          {body}
        </Pressable>
      ) : (
        <View style={styles.main} accessible accessibilityLabel={`${summary}. ${status.note}`}>
          {body}
        </View>
      )}
      {hasMenu ? (
        <View style={styles.menu}>
          <ActionMenu
            title={business.businessName}
            accessibilityLabel={`Actions for ${business.businessName}`}
            items={menuItems}
            isDisabled={action.isPending}
          />
        </View>
      ) : null}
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
