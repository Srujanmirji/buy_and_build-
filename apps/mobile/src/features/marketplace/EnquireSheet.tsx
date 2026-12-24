import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useLocation } from '@/features/location/locationStore';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { TextField } from '@/features/ui/TextField';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import {
  MAX_MESSAGE,
  MAX_SELLERS,
  buildEnquiry,
  enquiryOutcome,
  initialPick,
  togglePick,
} from './enquiry';
import { useSellersStocking, useSendEnquiry } from './useMarketplace';

export interface EnquireTarget {
  /** A product: the buyer picks among the sellers near them who sell it. */
  product?: { skuCode: string; name: string; unit: string };
  /** With a product: one seller the buyer chose on its page, ticked alone to start with. */
  preselect?: string;
  /** A seller: a general enquiry to that one shop, or about one of its products. */
  seller?: { id: string; businessName: string };
}

/**
 * Enquire now: the buyer's name and number go to the sellers they pick, and
 * those sellers call back with a price. It replaces Add to cart while
 * delivery isn't ready (DESIGN.md decision log, 14 Dec 2026).
 *
 * Signed out, the sheet still shows who would be asked, and its button signs
 * in first and comes back here, so nothing is sent from a phone nobody owns.
 */
export function EnquireSheet({
  target,
  onClose,
}: {
  target: EnquireTarget | null;
  onClose: () => void;
}) {
  return target ? <EnquireForm target={target} onClose={onClose} /> : null;
}

function EnquireForm({ target, onClose }: { target: EnquireTarget; onClose: () => void }) {
  const c = useColors();
  const { user } = useSession();
  const { pincode } = useLocation();
  const path = usePathname();
  const send = useSendEnquiry();

  // With a seller named, that seller is the only one asked. Otherwise, the
  // sellers near the buyer who sell this product.
  const stocking = useSellersStocking(
    target.seller ? null : (target.product?.skuCode ?? null),
    pincode,
  );
  const sellers = target.seller
    ? [{ id: target.seller.id, businessName: target.seller.businessName, inStock: true }]
    : (stocking.data?.items ?? []);

  // Null until the buyer changes the ticks: until then, the in-stock sellers
  // are ticked, worked out from whatever has arrived.
  const [chosen, setChosen] = useState<string[] | null>(null);
  const picked = chosen ?? initialPick(sellers, target.preselect);
  const [quantityText, setQuantityText] = useState('');
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const title = target.product
    ? `Enquire about ${target.product.name}`
    : `Enquire with ${target.seller?.businessName ?? ''}`;

  if (send.data) {
    return (
      <Sheet
        isVisible
        title="Enquiry sent"
        onClose={onClose}
        footer={<Button label="Done" onPress={onClose} />}
      >
        <Text style={[textStyles.body, { color: c.ink }]} accessibilityRole="alert">
          {enquiryOutcome(send.data)}
        </Text>
      </Sheet>
    );
  }

  const submit = () => {
    if (!user) {
      onClose();
      router.push(`/auth?next=${encodeURIComponent(path)}`);
      return;
    }

    const built = buildEnquiry({
      pincode,
      sellerIds: picked,
      skuCode: target.product?.skuCode,
      quantityText,
      message,
    });
    if (!built.ok) {
      setProblem(built.error);
      return;
    }
    setProblem(null);
    send.mutate(built.request);
  };

  const count = picked.length;
  const isNobodySelling =
    !target.seller &&
    Boolean(pincode) &&
    !stocking.isPending &&
    !stocking.error &&
    sellers.length === 0;
  // Then there is nothing to fill in or send, only the reason why.
  const isNobodyToAsk = isNobodySelling || (!target.seller && !pincode);
  const label = !user
    ? 'Sign in to send'
    : `Send to ${count} ${count === 1 ? 'seller' : 'sellers'}`;

  return (
    <Sheet
      isVisible
      title={title}
      onClose={onClose}
      footer={
        isNobodyToAsk ? undefined : (
          <Button
            label={label}
            onPress={submit}
            isLoading={send.isPending}
            disabled={Boolean(user) && count === 0}
          />
        )
      }
    >
      {!target.seller ? (
        <View style={styles.block}>
          {isNobodySelling ? null : (
            <Text style={[textStyles.caption, { color: c.muted }]}>
              {pincode
                ? `Sellers near ${pincode} who sell this · pick up to ${MAX_SELLERS}`
                : 'Set your pincode on the Materials home to see which sellers serve it.'}
            </Text>
          )}
          {stocking.isPending && pincode ? <ActivityIndicator color={c.muted} /> : null}
          {stocking.error ? (
            <Text style={[textStyles.footnote, { color: c.error }]}>{stocking.error.message}</Text>
          ) : null}
          {isNobodySelling ? (
            <Text style={[textStyles.footnote, { color: c.muted }]}>
              No seller near {pincode} sells this yet.
            </Text>
          ) : null}
          {sellers.map((seller) => {
            const isOn = picked.includes(seller.id);
            return (
              <Pressable
                key={seller.id}
                onPress={() => setChosen(togglePick(picked, seller.id))}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isOn }}
                style={[
                  styles.seller,
                  {
                    borderColor: isOn ? c.ink : c.border,
                    backgroundColor: isOn ? c.actionPale : c.surface,
                  },
                ]}
              >
                <View
                  style={[
                    styles.tick,
                    {
                      borderColor: isOn ? c.ink : c.muted,
                      backgroundColor: isOn ? c.ink : 'transparent',
                    },
                  ]}
                >
                  {isOn ? <Text style={[styles.tickMark, { color: c.onInk }]}>✓</Text> : null}
                </View>
                <Text style={[textStyles.headline, styles.sellerName, { color: c.ink }]}>
                  {seller.businessName}
                </Text>
                {!seller.inStock ? (
                  <Text style={[textStyles.caption, { color: c.muted }]}>Out of stock now</Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {target.product && !isNobodyToAsk ? (
        <TextField
          label={`Quantity, in ${target.product.unit} (optional)`}
          value={quantityText}
          onChangeText={(next) => setQuantityText(next.replace(/[^\d]/g, ''))}
          keyboardType="number-pad"
          maxLength={7}
        />
      ) : null}
      {isNobodyToAsk ? null : (
        <>
          <TextField
            label="Anything else? (optional)"
            value={message}
            onChangeText={setMessage}
            multiline
            maxLength={MAX_MESSAGE}
            placeholder="When you need it, grade or size, site location…"
          />
          <Text style={[textStyles.footnote, { color: c.muted }]}>
            Sending shares your name and phone number with the sellers you picked, so they can call
            you with a price.
          </Text>
        </>
      )}
      {problem ? (
        <Text style={[textStyles.footnote, { color: c.error }]} accessibilityRole="alert">
          {problem}
        </Text>
      ) : null}
      {send.error ? (
        <Text style={[textStyles.footnote, { color: c.error }]} accessibilityRole="alert">
          {send.error.message}
        </Text>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8 },
  seller: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  sellerName: { flex: 1 },
  tick: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickMark: { fontSize: 14, fontWeight: '700' },
});
