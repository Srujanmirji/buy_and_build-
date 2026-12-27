import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { Share, StyleSheet, Text, View } from 'react-native';
import { IconRow } from '@/features/catalogue/IconRow';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { HeaderButton, ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { ASSET_BASE_URL } from '@/lib/config';
import { displayMaxScale, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { shopCount, shopShareMessage } from './productWords';
import { useNearbySellers } from './useMarketplace';

const OTHERS = 3;

interface ShopHeaderProps {
  sellerId: string;
  name: string;
  total: number;
  pincode: string;
  onEnquire: () => void;
}

/**
 * The seller's name, how much reaches the buyer, and Enquire. With nothing
 * listed, `NothingListed` has the button.
 *
 * No "Verified seller" badge: the shop's answer does not say whether it is.
 */
export function ShopHeader({ sellerId, name, total, pincode, onEnquire }: ShopHeaderProps) {
  const share = () =>
    void Share.share({ message: shopShareMessage(name, sellerId, ASSET_BASE_URL) }).catch(
      () => undefined,
    );
  return (
    <ShopTop
      title={name}
      note={shopCount(total, pincode)}
      right={<HeaderButton icon="share" label="Share" isPale onPress={share} />}
    >
      {total > 0 ? <Button label="Enquire with shop" onPress={onEnquire} /> : null}
    </ShopTop>
  );
}

/** The top of a shop's page on the pale tint: its tile, a title and a line under it. */
export function ShopTop({
  title,
  note,
  isPinned,
  right,
  children,
}: {
  title: string;
  note: string;
  isPinned?: boolean;
  right?: ReactNode;
  children?: ReactNode;
}) {
  const c = useColors();
  return (
    <ScreenHeader leading="back" isPale isPinned={isPinned} right={right}>
      <View style={styles.who}>
        <View style={[styles.tile, { backgroundColor: c.page }]}>
          <Icon name="shop" size={28} color={c.ink} />
        </View>
        <View style={styles.words}>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={displayMaxScale}
            style={[textStyles.title, { color: c.ink }]}
          >
            {title}
          </Text>
          <Text style={[textStyles.body, { color: c.ink }]}>{note}</Text>
        </View>
      </View>
      {children}
    </ScreenHeader>
  );
}

interface NothingListedProps {
  sellerId: string;
  pincode: string;
  onEnquire: () => void;
  onChangePincode: () => void;
}

/** Nothing for this pincode: say so, and where to go instead. */
export function NothingListed({
  sellerId,
  pincode,
  onEnquire,
  onChangePincode,
}: NothingListedProps) {
  const { state } = useNearbySellers(pincode);
  const others =
    state.kind === 'ready'
      ? state.cards.filter((seller) => seller.id !== sellerId).slice(0, OTHERS)
      : [];
  return (
    <View>
      <ScreenState
        kind="empty"
        icon="blocks"
        title="Nothing for your pincode"
        message={`This shop lists nothing that reaches ${pincode} yet. You can still ask them.`}
        action={{ label: 'Enquire with shop', onPress: onEnquire }}
      />
      <OverlapCard>
        <IconRow
          icon="pin"
          title={`Your pincode is ${pincode}`}
          detail="Try another site"
          onPress={onChangePincode}
        />
        <IconRow
          icon="grid"
          title="See all materials"
          onPress={() => router.dismissTo('/materials')}
          isRuled
        />
      </OverlapCard>
      {others.length > 0 ? (
        <View style={styles.others}>
          <SectionTitle title="Shops that do reach you" />
          <OverlapCard>
            {others.map(({ id, name, categories }, index) => (
              <IconRow
                key={id}
                icon="shop"
                title={name}
                detail={categories.map((each) => each.name).join(', ') || undefined}
                right={
                  <Button
                    label="Open"
                    variant="soft"
                    size="small"
                    accessibilityLabel={`Open ${name}`}
                    onPress={() => router.push(`/shop/${id}`)}
                  />
                }
                isRuled={index > 0}
              />
            ))}
          </OverlapCard>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  tile: {
    width: 72,
    height: 72,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1, gap: 2 },
  others: { marginTop: 20 },
});
