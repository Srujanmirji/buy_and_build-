import { router } from 'expo-router';
import { AccessibilityInfo, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import type { OwnProvider } from '@buybuild/contracts/types';
import { ActionMenu } from '@/features/ui/ActionMenu';
import { StatusPill } from '@/features/ui/StatusPill';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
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

  const body = (
    <View style={styles.words}>
      <Text style={[textStyles.headline, { color: c.ink }]}>{business.businessName}</Text>
      <Text style={[textStyles.footnote, { color: c.muted }]}>{tradeLabel(business.category)}</Text>
      <StatusPill label={status.label} tone={status.tone} />
      {business.status !== 'published' ? (
        <Text style={[textStyles.footnote, { color: c.muted }]} selectable>
          {status.note}
        </Text>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.card, { borderColor: c.border, backgroundColor: c.surface }]}>
      {canOpen ? (
        <Pressable
          onPress={() => router.push(`/services/${business.listingCode}`)}
          accessibilityRole="button"
          accessibilityLabel={summary}
          accessibilityHint="Opens the page customers see"
          style={styles.main}
        >
          {body}
        </Pressable>
      ) : (
        <View style={styles.main} accessible accessibilityLabel={`${summary}. ${status.note}`}>
          {body}
        </View>
      )}
      {menuItems.length ? (
        <ActionMenu
          title={business.businessName}
          accessibilityLabel={`Actions for ${business.businessName}`}
          items={menuItems}
          isDisabled={action.isPending}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
    padding: 12,
    minHeight: minTouch,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  main: { flex: 1 },
  words: { gap: 4, alignItems: 'flex-start' },
});
