import { useEffect } from 'react';
import { router } from 'expo-router';
import { AccessibilityInfo, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PublicProvider } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { shareBusiness } from './BusinessHero';
import { IconRow, RowsCard } from './IconRow';
import { providerPlace } from './providerDisplay';
import { ProviderSummary } from './ProviderRow';

/** After listing, once the server has taken it. Stands in for the form, so no link can show it unearned. */
export function BusinessListed({ business }: { business: PublicProvider }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  useEffect(() => AccessibilityInfo.announceForAccessibility('Your business is listed'), []);
  const goToSell = () => router.dismissTo('/sell');
  const { businessName, listingCode } = business;

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={styles.screen}
        contentContainerStyle={styles.page}
      >
        <ScreenHeader leading="close" onLeading={goToSell} title="Business listed" />
        <HousePanel
          look="good"
          icon="check"
          title={`${businessName} is live`}
          message="People looking for your kind of work can find it now."
        />
        <View
          style={[
            styles.sections,
            { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right },
          ]}
        >
          <View style={styles.group}>
            <SectionTitle title="How people see you" />
            <ProviderSummary provider={business} index={0} detail={providerPlace(business)} />
          </View>
          <View style={styles.group}>
            <SectionTitle title="Get your first customer" />
            <RowsCard>
              <IconRow
                icon="share"
                title="Share your page"
                subtitle="Send it to people you know"
                onPress={() =>
                  void Share.share({ message: shareBusiness(businessName, listingCode) }).catch(
                    () => undefined,
                  )
                }
              />
              <IconRow
                icon="image"
                title="Add photos of your work"
                subtitle="Customers see them on your page"
                onPress={() => router.push(`/sell/work/${listingCode}`)}
              />
            </RowsCard>
          </View>
          <Text style={[textStyles.note, { color: c.muted }]}>
            We review every listing and tell you if anything needs changing.
          </Text>
        </View>
      </ScrollView>
      <StatusBarCover />
      <StickyAction
        secondary={<Button label="Go to Sell" variant="secondary" onPress={goToSell} />}
      >
        <Button label="See my page" onPress={() => router.replace(`/services/${listingCode}`)} />
      </StickyAction>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 24 },
  sections: { gap: 20 },
  group: { gap: 12 },
});
