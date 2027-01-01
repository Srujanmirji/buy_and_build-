import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { formatINR } from '@buybuild/utils/formatters';
import { router, usePathname, useSegments } from 'expo-router';
import { BlockedNotice } from '@/features/account/BlockedNotice';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { IconRow } from '@/features/catalogue/IconRow';
import { TintCard } from '@/features/catalogue/TintCard';
import { MaterialPhoto } from '@/features/catalogue/MaterialPhoto';
import { useLocation } from '@/features/location/locationStore';
import { tabMethod } from '@/features/navigation/sections';
import { Button } from '@/features/ui/Button';
import { CheckboxRow } from '@/features/ui/CheckboxRow';
import { HousePanel } from '@/features/ui/HousePanel';
import { Icon } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import { TextField } from '@/features/ui/TextField';
import { TextLink } from '@/features/ui/TextLink';
import { useSession } from '@/lib/sessionContext';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import {
  MAX_MESSAGE,
  MAX_SELLERS,
  enquiryOutcome,
  enquiryStep,
  initialPick,
  keepPicked,
  signInPath,
  togglePick,
  type EnquireTarget,
  type EnquiryForm,
} from './enquiry';
import { holdEnquiry } from './enquiryHold';
import { manyOf } from './productWords';
import { PincodeSheet } from './PincodeSheet';
import { dispatchText, type StockingSeller } from './sellerOffers';
import { useSellersStocking, useSendEnquiry } from './useMarketplace';

export type { EnquireTarget };

const PHOTO = 48;

interface EnquireSheetProps {
  /** The page it is on, as `useEnquirySheet` was told. */
  place: string;
  target: EnquireTarget | null;
  /** Where sign-in comes back to, for a page whose pathname alone would lose its tab or its words. */
  returnTo?: string;
  /** What a guest had filled in before signing in. */
  restored?: EnquiryForm;
  onClose: () => void;
}

/**
 * Enquire now: the buyer's name and number go to the sellers they pick, and
 * those sellers call back with a price. It replaces Add to cart while
 * delivery isn't ready (DESIGN.md decision log, 14 Dec 2026).
 *
 * Signed out, the sheet still shows who would be asked, and its button signs
 * in first and comes back here, so nothing is sent from a phone nobody owns.
 * What was filled in is held meanwhile, and only another tap sends it.
 */
export function EnquireSheet({ target, onClose, ...rest }: EnquireSheetProps) {
  const { pincode } = useLocation();
  const block = useAccountBlock();
  if (target && block) {
    return (
      <Sheet isVisible title="Enquiry" onClose={onClose}>
        <BlockedNotice block={block} onLeave={onClose} />
      </Sheet>
    );
  }
  // Without a pincode there are no sellers to pick, so that is asked first; the enquiry follows once it is set.
  if (target && !pincode) return <PincodeSheet isVisible onClose={onClose} onChosen={() => {}} />;
  return target ? <EnquireForm target={target} onClose={onClose} {...rest} /> : null;
}

function EnquireForm({ place, target, restored, returnTo, onClose }: EnquireSheetProps & { target: EnquireTarget }) {
  const c = useColors();
  const { user, signOutCount } = useSession();
  const { pincode } = useLocation();
  const path = usePathname();
  const send = useSendEnquiry();

  // With a seller named, that seller is the only one asked. Otherwise, the
  // sellers near the buyer who sell this product.
  const stocking = useSellersStocking(
    target.seller ? null : (target.product?.skuCode ?? null),
    pincode,
  );
  const stockists = target.seller ? [] : (stocking.data?.items ?? []);
  const sellers = target.seller ? [{ id: target.seller.id, inStock: true }] : stockists;

  // Null until the buyer changes the ticks: until then, the in-stock sellers
  // are ticked, worked out from whatever has arrived.
  const [chosen, setChosen] = useState<string[] | null>(restored?.chosen ?? null);
  const picked = chosen ? keepPicked(chosen, sellers) : initialPick(sellers, target.preselect);
  const [quantityText, setQuantityText] = useState(restored?.quantityText ?? '');
  const [message, setMessage] = useState(restored?.message ?? '');
  const [problem, setProblem] = useState<string | null>(null);

  const title = target.product ? 'Ask for a price' : `Ask ${target.seller?.businessName ?? ''}`;

  const submit = () => {
    const step = enquiryStep(Boolean(user), {
      pincode,
      sellerIds: picked,
      skuCode: target.product?.skuCode,
      quantityText,
      message,
    });
    if (step.kind === 'sign-in') {
      // The pincode is not held: the location keeps what was chosen through sign-in.
      holdEnquiry({ place, target, chosen, quantityText, message, signOutCount });
      onClose();
      router.push(signInPath(returnTo ?? path));
      return;
    }
    if (step.kind === 'fix') {
      setProblem(step.error);
      return;
    }
    setProblem(null);
    send.mutate(step.request);
  };

  const count = picked.length;
  // A guest's button signs in, so only a signed-in buyer's can be waiting for a shop.
  const why = user && count === 0 ? 'Pick a shop to send your enquiry.' : '';
  const isNobodySelling =
    !target.seller &&
    Boolean(pincode) &&
    !stocking.isPending &&
    !stocking.error &&
    sellers.length === 0;
  // No sellers, or none yet: nothing to fill in or send, only the reason why.
  const isNobodyToAsk = !target.seller && sellers.length === 0;
  // One sheet from start to end: only what is in it changes once the enquiry has gone.
  const sent = send.data;
  return (
    <Sheet
      isVisible
      title={sent ? (sent.sentTo.length > 0 ? 'Enquiry sent' : 'Enquiry') : title}
      onClose={onClose}
      footer={
        sent || isNobodyToAsk ? undefined : (
          <View style={styles.send}>
            {why ? <Text style={[textStyles.note, styles.why, { color: c.muted }]}>{why}</Text> : null}
            <Button
              label={user ? 'Send enquiry' : 'Sign in to send'}
              accessibilityLabel={user ? `Send enquiry to ${count} ${count === 1 ? 'shop' : 'shops'}` : undefined}
              accessibilityHint={why || undefined}
              onPress={submit}
              isLoading={send.isPending}
              disabled={why !== ''}
            />
          </View>
        )
      }
    >
      {sent ? (
        <Sent result={sent} onClose={onClose} />
      ) : (
        // One child, so the gaps inside are the design's and not the sheet's own.
        <View style={styles.form}>
          {target.product ? (
            <View style={styles.product} accessible>
              <View style={styles.photo}>
                <MaterialPhoto category={target.product.category ?? ''} imageUrl={target.product.imageUrl} height={PHOTO} iconSize={22} />
              </View>
              <View style={styles.grow}>
                <Text style={[textStyles.rowTitle, { color: c.ink }]}>{target.product.name}</Text>
                <Text style={[textStyles.note, { color: c.muted }]}>{`Near ${pincode}`}</Text>
              </View>
            </View>
          ) : null}
          {target.seller ? (
            <Text style={[textStyles.body, { color: c.muted }]}>
              {target.product ? `Goes to ${target.seller.businessName}` : 'Only this shop gets your enquiry.'}
            </Text>
          ) : (
            <>
              {isNobodySelling ? (
                <Text style={[textStyles.body, { color: c.ink }]}>{`No shop near ${pincode} sells this yet.`}</Text>
              ) : (
                <View style={styles.who}>
                  <Text accessibilityRole="header" style={[textStyles.rowTitle, styles.grow, { color: c.ink }]}>
                    Who should call you?
                  </Text>
                  <Text style={[textStyles.note, { color: c.muted }]}>{`${count} picked, up to ${MAX_SELLERS}`}</Text>
                </View>
              )}
              {stocking.isPending ? <ActivityIndicator color={c.muted} accessibilityLabel="Loading shops" /> : null}
              {stocking.error ? (
                <>
                  <Problem words={stocking.error.message} />
                  <TextLink label="Try again" variant="strong" onPress={() => void stocking.refetch()} />
                </>
              ) : null}
              {stockists.length > 0 ? (
                <View style={[styles.sellers, { backgroundColor: c.page }]}>
                  {stockists.map((seller, index) => (
                    <View key={seller.id} style={index > 0 && { borderTopWidth: 1, borderTopColor: c.line }}>
                    <CheckboxRow
                      isPlain
                      label={seller.businessName}
                      detail={sellerDetail(seller)}
                      isChecked={picked.includes(seller.id)}
                      onChange={() => setChosen(togglePick(picked, seller.id))}
                    />
                    </View>
                  ))}
                </View>
              ) : null}
            </>
          )}

          {isNobodyToAsk ? null : (
            <>
              {target.product ? (
                <TextField
                  label={`How many ${manyOf(target.product.unit)}? Optional`}
                  suffix={manyOf(target.product.unit)}
                  value={quantityText}
                  onChangeText={(next) => setQuantityText(next.replace(/[^\d]/g, ''))}
                  keyboardType="number-pad"
                  maxLength={7}
                />
              ) : null}
              <TextField
                // A shop's enquiry has no product, so the words carry what is wanted.
                label={target.product ? 'Anything else? Optional' : 'What do you need?'}
                value={message}
                onChangeText={setMessage}
                placeholder={target.product ? 'When you need it, where the site is' : 'When you need it, grade or size, where the site is'}
                hint={`${message.length} of ${MAX_MESSAGE} letters`}
                multiline
                multilineHeight={target.product ? 88 : 148}
                maxLength={MAX_MESSAGE}
              />
              {user ? null : (
                <TintCard icon="lock" title="Sign in before you send" detail="Shops need a name and number to call. What you filled in stays here." />
              )}
              <View style={styles.lock}>
                <Icon name="lock" size={16} color={c.ink} />
                <Text style={[textStyles.note, styles.grow, { color: c.muted }]}>
                  Sending shares your name and phone number with the shops you picked, so they can call you with a price.
                </Text>
              </View>
            </>
          )}
          {problem ? <Problem words={problem} /> : null}
          {send.error ? <Problem words={send.error.message} /> : null}
        </View>
      )}
    </Sheet>
  );
}

/** "₹385 before GST, dispatch same day". The price is the seller's own; the enquiry does not know the product's GST rate. */
function sellerDetail({ inStock, pricePaise, dispatchDays }: StockingSeller): string | undefined {
  if (!inStock) return 'Out of stock now';
  const price = pricePaise == null ? null : `${formatINR(pricePaise)} before GST`;
  const dispatch = dispatchText(dispatchDays);
  return [price, price && dispatch ? dispatch.replace('D', 'd') : dispatch].filter(Boolean).join(', ') || undefined;
}

/** Who will call, and who already had it. */
function Sent({ result, onClose }: { result: Parameters<typeof enquiryOutcome>[0]; onClose: () => void }) {
  const outcome = enquiryOutcome(result);
  const c = useColors();
  const segments = useSegments();
  useAnnounce(`${outcome.title}. ${outcome.message}`);
  return (
    <HousePanel
      look="good"
      icon="check"
      title={outcome.title}
      message={result.sentTo.length > 0 ? 'They will use the number on your account.' : undefined}
      isAlert
    >
      <View style={[styles.sellers, { backgroundColor: c.page }]}>
        {result.sentTo.map(({ businessName }) => (
          <IconRow key={businessName} icon="check" title={businessName} detail="Sent just now" />
        ))}
        {result.alreadySent.map(({ businessName }) => (
          <IconRow key={businessName} icon="clock" title={businessName} detail="You asked them already, so not sent again" />
        ))}
      </View>
      <Button label="Done" onPress={onClose} />
      <Button
        label="See my enquiries"
        variant="secondary"
        onPress={() => {
          onClose();
          router[tabMethod(segments, 'materials')]('/(materials)/(account)/my-material-enquiries', { withAnchor: true });
        }}
      />
    </HousePanel>
  );
}

export function Problem({ words }: { words: string }) {
  const c = useColors();
  useAnnounce(words);
  return (
    <Text style={[textStyles.note, { color: c.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      {words}
    </Text>
  );
}

const styles = StyleSheet.create({
  form: { gap: 14 },
  send: { gap: 10 },
  why: { textAlign: 'center' },
  who: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 },
  grow: { flex: 1 },
  product: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  photo: { width: PHOTO, height: PHOTO, overflow: 'hidden', borderRadius: radius.control, borderCurve: 'continuous' },
  sellers: { paddingHorizontal: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  lock: { flexDirection: 'row', gap: 10 },
});
