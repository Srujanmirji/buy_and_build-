import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { router, usePathname, useSegments } from 'expo-router';
import { BlockedNotice } from '@/features/account/BlockedNotice';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { useLocation } from '@/features/location/locationStore';
import { tabMethod } from '@/features/navigation/sections';
import { Button } from '@/features/ui/Button';
import { CheckboxRow } from '@/features/ui/CheckboxRow';
import { HousePanel } from '@/features/ui/HousePanel';
import { Sheet } from '@/features/ui/Sheet';
import { TextField } from '@/features/ui/TextField';
import { TextLink } from '@/features/ui/TextLink';
import { useSession } from '@/lib/sessionContext';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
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
import { useSellersStocking, useSendEnquiry } from './useMarketplace';

export type { EnquireTarget };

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
  const sellers = target.seller
    ? [{ id: target.seller.id, businessName: target.seller.businessName, inStock: true }]
    : (stocking.data?.items ?? []);

  // Null until the buyer changes the ticks: until then, the in-stock sellers
  // are ticked, worked out from whatever has arrived.
  const [chosen, setChosen] = useState<string[] | null>(restored?.chosen ?? null);
  const picked = chosen ? keepPicked(chosen, sellers) : initialPick(sellers, target.preselect);
  const [quantityText, setQuantityText] = useState(restored?.quantityText ?? '');
  const [message, setMessage] = useState(restored?.message ?? '');
  const [problem, setProblem] = useState<string | null>(null);

  const title = target.product
    ? `Enquire about ${target.product.name}`
    : `Enquire with ${target.seller?.businessName ?? ''}`;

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
  const isNobodySelling =
    !target.seller &&
    Boolean(pincode) &&
    !stocking.isPending &&
    !stocking.error &&
    sellers.length === 0;
  // No sellers, or none yet: nothing to fill in or send, only the reason why.
  const isNobodyToAsk = !target.seller && sellers.length === 0;
  const label = !user
    ? 'Sign in to send'
    : `Send to ${count} ${count === 1 ? 'seller' : 'sellers'}`;

  // One sheet from start to end: only what is in it changes once the enquiry has gone.
  const sent = send.data;
  return (
    <Sheet
      isVisible
      title={sent ? (sent.sentTo.length > 0 ? 'Enquiry sent' : 'Enquiry') : title}
      onClose={onClose}
      footer={
        sent || isNobodyToAsk ? undefined : (
          <Button
            label={label}
            onPress={submit}
            isLoading={send.isPending}
            disabled={Boolean(user) && count === 0}
          />
        )
      }
    >
      {sent ? (
        <Sent result={sent} onClose={onClose} />
      ) : (
        // One child, so the gaps inside are the design's and not the sheet's own.
        <View style={styles.form}>
          {/* Asking one shop about one product: the title names the product, so this names who gets the number. */}
          {target.seller && target.product ? (
            <Text style={[textStyles.bodySmall, { color: c.muted }]}>Goes to {target.seller.businessName}</Text>
          ) : null}
          {!target.seller ? (
            <>
              <Text style={[textStyles.bodySmall, { color: c.muted }]}>
                {isNobodySelling
                  ? `No seller near ${pincode} sells this yet.`
                  : `Pick up to ${MAX_SELLERS} sellers near ${pincode}`}
              </Text>
              {stocking.isPending ? (
                <ActivityIndicator color={c.muted} style={styles.wait} accessibilityLabel="Loading sellers" />
              ) : null}
              {stocking.error ? (
                <>
                  <Problem words={stocking.error.message} />
                  <TextLink label="Try again" variant="strong" onPress={() => void stocking.refetch()} />
                </>
              ) : null}
              <View style={styles.sellers}>
                {sellers.map((seller) => (
                  <CheckboxRow
                    key={seller.id}
                    tone="materials"
                    label={seller.businessName}
                    detail={seller.inStock ? undefined : 'Out of stock now'}
                    isChecked={picked.includes(seller.id)}
                    onChange={() => setChosen(togglePick(picked, seller.id))}
                  />
                ))}
              </View>
            </>
          ) : null}

          {isNobodyToAsk ? null : (
            <>
              <View style={styles.fields}>
                {target.product ? (
                  <TextField
                    label={`Quantity, in ${manyOf(target.product.unit)} (optional)`}
                    value={quantityText}
                    onChangeText={(next) => setQuantityText(next.replace(/[^\d]/g, ''))}
                    keyboardType="number-pad"
                    maxLength={7}
                  />
                ) : null}
                <TextField
                  label="Anything else? (optional)"
                  value={message}
                  onChangeText={setMessage}
                  // A shop's enquiry has no product, so the words carry what is wanted.
                  placeholder={target.product ? undefined : 'When you need it, grade or size, site location'}
                  multiline
                  multilineHeight={target.product ? 88 : 125}
                  maxLength={MAX_MESSAGE}
                />
              </View>
              <Text style={[textStyles.note, styles.note, { color: c.muted }]}>
                Sending shares your name and phone number with the sellers you picked, so they can call you with a price.
              </Text>
            </>
          )}
          {problem ? <Problem words={problem} /> : null}
          {send.error ? <Problem words={send.error.message} /> : null}
        </View>
      )}
    </Sheet>
  );
}

/** The house that says who will call, or who already had it. */
function Sent({ result, onClose }: { result: Parameters<typeof enquiryOutcome>[0]; onClose: () => void }) {
  const outcome = enquiryOutcome(result);
  const segments = useSegments();
  useAnnounce(`${outcome.title}. ${outcome.message}`);
  return (
    <HousePanel tone="materials" icon="check" title={outcome.title} message={outcome.message} isAlert>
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

function Problem({ words }: { words: string }) {
  const c = useColors();
  useAnnounce(words);
  return (
    <Text style={[textStyles.caption, styles.note, { color: c.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      {words}
    </Text>
  );
}

const styles = StyleSheet.create({
  // The first line sits right under the title.
  form: { marginTop: -8 },
  sellers: { marginTop: 8 },
  wait: { marginTop: 20 },
  fields: { marginTop: 14, gap: 16 },
  note: { marginTop: 12 },
});
