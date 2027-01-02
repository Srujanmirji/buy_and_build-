import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router, useSegments } from 'expo-router';
import { BlockedNotice } from '@/features/account/BlockedNotice';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { IconRow } from '@/features/catalogue/IconRow';
import { TintCard } from '@/features/catalogue/TintCard';
import { tabMethod } from '@/features/navigation/sections';
import { Button } from '@/features/ui/Button';
import { CheckboxRow } from '@/features/ui/CheckboxRow';
import { HousePanel } from '@/features/ui/HousePanel';
import { Icon } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import { TextField } from '@/features/ui/TextField';
import { useSession } from '@/lib/sessionContext';
import { radius, stackFromScale, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { MAX_MESSAGE, MAX_SELLERS, joined, signInPath, togglePick } from './enquiry';
import { holdEnquiry } from './enquiryHold';
import { Problem } from './EnquireSheet';
import {
  buildList,
  listOutcome,
  sendProblem,
  shopDetail,
  type ListItem,
  type ListedProduct,
  type ListShop,
  type SentNames,
} from './materialList';
import { useSendEnquiryList } from './useMarketplace';

interface AskShopsSheetProps {
  /** The page it is on, as `useEnquirySheet` was told. */
  place: string;
  pincode: string | null;
  /** What would be sent: the listed products still on sale. */
  items: readonly ListItem[];
  products: readonly ListedProduct[];
  shops: readonly ListShop[];
  picked: readonly string[];
  onPick: (picked: string[]) => void;
  /** Products none of the ticked shops sells. */
  unsold: readonly string[];
  message: string;
  onMessage: (message: string) => void;
  isLoading: boolean;
  /** `isSent` once an enquiry has gone, so the next one starts afresh. */
  onClose: (isSent: boolean) => void;
}

/**
 * Who should call about "Your list": up to five shops, one note, one send.
 * A guest sees the same, signs in, and comes back to tap Send themselves.
 */
export function AskShopsSheet({
  place,
  pincode,
  items,
  products,
  shops,
  picked,
  onPick,
  unsold,
  message,
  onMessage,
  isLoading,
  onClose,
}: AskShopsSheetProps) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const { user, signOutCount } = useSession();
  const block = useAccountBlock();
  const send = useSendEnquiryList();
  const [problem, setProblem] = useState<string | null>(null);
  // Taken at the tap: by the time the answer shows, what was sent has left the list.
  const [names, setNames] = useState<SentNames | null>(null);
  const close = () => onClose(send.isSuccess);
  const limitWords =
    picked.length >= MAX_SELLERS ? `${MAX_SELLERS} picked. Untick one to pick another.` : '';
  const unsoldWords =
    unsold.length > 0
      ? `Nobody you picked sells ${joined(unsold)}. ${unsold.length === 1 ? 'It stays' : 'They stay'} on your list.`
      : '';
  // Said aloud: the rows go dim and the line appears with nothing else to tell a screen reader why.
  useAnnounce(limitWords);
  useAnnounce(unsoldWords);

  if (block) {
    return (
      <Sheet isVisible title="Enquiry" onClose={close}>
        <BlockedNotice block={block} onLeave={close} />
      </Sheet>
    );
  }

  const outcome = send.data && names ? listOutcome(send.data, names) : null;
  const pickedNames = shops.filter((shop) => picked.includes(shop.id)).map((shop) => shop.name);
  const why = user && picked.length === 0 ? 'Pick a shop to send your enquiry.' : '';

  const submit = () => {
    if (!user) {
      holdEnquiry({
        place,
        target: {},
        chosen: [...picked],
        quantityText: '',
        message,
        signOutCount,
      });
      close();
      router.push(signInPath(place));
      return;
    }
    const built = buildList({ pincode, sellerIds: picked, items, message });
    if (!built.ok) {
      setProblem(built.error);
      return;
    }
    setProblem(null);
    setNames({
      shops: Object.fromEntries(shops.map((shop) => [shop.id, shop.name])),
      products: Object.fromEntries(products.map((product) => [product.skuCode, product.name])),
    });
    send.mutate(built.request);
  };

  // Pinned with Send, so that nobody sends without seeing it. Large words would leave the page no room.
  const isNamedInPage = fontScale > stackFromScale;
  const whoGetsIt =
    pickedNames.length > 0 ? (
      <View style={styles.lock}>
        <Icon name="lock" size={16} color={c.ink} />
        <Text style={[textStyles.note, styles.grow, { color: c.muted }]}>
          {`Your name and phone number go to ${joined(pickedNames)}.`}
        </Text>
      </View>
    ) : null;

  return (
    <Sheet
      isVisible
      title={outcome ? (outcome.isSent ? 'Enquiry sent' : 'Enquiry') : 'Ask shops for a price'}
      onClose={close}
      footer={
        outcome || items.length === 0 || shops.length === 0 ? undefined : (
          <View style={styles.send}>
            {isNamedInPage ? null : whoGetsIt}
            {why ? (
              <Text style={[textStyles.note, styles.why, { color: c.muted }]}>{why}</Text>
            ) : null}
            {/* Pinned too: at the end of the page the keyboard leaves it half hidden. */}
            {problem ? <Problem words={problem} /> : null}
            {send.error ? <Problem words={sendProblem(send.error)} /> : null}
            <Button
              label={user ? 'Send enquiry' : 'Sign in to send'}
              accessibilityLabel={
                user
                  ? `Send enquiry to ${picked.length} ${picked.length === 1 ? 'shop' : 'shops'}`
                  : undefined
              }
              accessibilityHint={why || undefined}
              onPress={submit}
              isLoading={send.isPending}
              disabled={why !== ''}
            />
          </View>
        )
      }
    >
      {outcome ? (
        <Sent outcome={outcome} onClose={close} />
      ) : items.length === 0 ? (
        // Somebody else signed in from this sheet, and the list was not theirs.
        <Text style={[textStyles.body, { color: c.ink }]}>Nothing on your list yet.</Text>
      ) : isLoading ? (
        <ActivityIndicator color={c.muted} accessibilityLabel="Loading shops" />
      ) : shops.length === 0 ? (
        <Text style={[textStyles.body, { color: c.ink }]}>
          {pincode
            ? `No shop near ${pincode} sells these yet.`
            : 'Set your pincode first, so we know which shops serve it.'}
        </Text>
      ) : (
        <View style={styles.form}>
          <View style={styles.who}>
            <Text
              accessibilityRole="header"
              style={[textStyles.rowTitle, styles.whoTitle, { color: c.ink }]}
            >
              Who should call you?
            </Text>
            <Text style={[textStyles.note, { color: c.muted }]} accessibilityLiveRegion="polite">
              {limitWords || `${picked.length} picked, up to ${MAX_SELLERS}`}
            </Text>
          </View>
          <View style={[styles.box, { backgroundColor: c.page }]}>
            {shops.map((shop, index) => (
              <View
                key={shop.id}
                style={index > 0 && { borderTopWidth: 1, borderTopColor: c.line }}
              >
                <CheckboxRow
                  isPlain
                  label={shop.name}
                  detail={shopDetail(shop, products.length)}
                  isChecked={picked.includes(shop.id)}
                  isDisabled={picked.length >= MAX_SELLERS && !picked.includes(shop.id)}
                  onChange={() => onPick(togglePick(picked, shop.id))}
                />
              </View>
            ))}
          </View>
          {unsoldWords ? (
            <Text style={[textStyles.note, { color: c.ink }]} accessibilityLiveRegion="polite">
              {unsoldWords}
            </Text>
          ) : null}
          <TextField
            label="Anything else? Optional"
            value={message}
            onChangeText={onMessage}
            placeholder="When you need it, where the site is"
            hint={`${message.length} of ${MAX_MESSAGE} letters`}
            multiline
            multilineHeight={88}
            maxLength={MAX_MESSAGE}
          />
          {user ? null : (
            <TintCard
              icon="lock"
              title="Sign in before you send"
              detail="Shops need a name and number to call. What you filled in stays here."
            />
          )}
          {isNamedInPage ? whoGetsIt : null}
        </View>
      )}
    </Sheet>
  );
}

/** Who will call, who already had it, and what is still on the list. */
function Sent({
  outcome,
  onClose,
}: {
  outcome: ReturnType<typeof listOutcome>;
  onClose: () => void;
}) {
  const c = useColors();
  const segments = useSegments();
  const { title, isSent, hasEnquiries, rows, notes } = outcome;
  useAnnounce([title, ...rows.map((row) => `${row.name}: ${row.words}`), ...notes].join('. '));
  return (
    <HousePanel
      look={isSent ? 'good' : 'tint'}
      icon={isSent ? 'check' : 'info'}
      title={title}
      isAlert
    >
      {rows.length > 0 ? (
        <View style={[styles.box, { backgroundColor: c.page }]}>
          {rows.map((row) => (
            <IconRow
              key={row.id}
              icon={row.isSent ? 'check' : 'clock'}
              title={row.name}
              detail={row.words}
            />
          ))}
        </View>
      ) : null}
      {notes.map((note) => (
        <Text key={note} style={[textStyles.body, { color: c.ink }]}>
          {note}
        </Text>
      ))}
      <Button label="Done" onPress={onClose} />
      {hasEnquiries ? (
        <Button
          label="See my enquiries"
          variant="secondary"
          onPress={() => {
            onClose();
            router[tabMethod(segments, 'materials')](
              '/(materials)/(account)/my-material-enquiries',
              { withAnchor: true },
            );
          }}
        />
      ) : null}
    </HousePanel>
  );
}

const styles = StyleSheet.create({
  form: { gap: 14 },
  send: { gap: 10 },
  why: { textAlign: 'center' },
  who: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 },
  // No `flexShrink`: with both, Yoga starts the only flexible child at no width, and the count never wraps.
  whoTitle: { flexGrow: 1 },
  grow: { flex: 1 },
  box: { paddingHorizontal: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  lock: { flexDirection: 'row', gap: 10 },
});
