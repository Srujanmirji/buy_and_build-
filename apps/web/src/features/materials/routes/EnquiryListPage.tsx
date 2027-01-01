import { type FormEvent, useRef, useState } from 'react';
import { type MetaFunction, Navigate } from 'react-router';
import { LocationPickerModal } from '../../../shared/components/LocationPickerModal';
import { SignInDialog } from '../../../shared/components/SignInDialog';
import { useMaterialsOrdering } from '../../../shared/hooks/use-materials-ordering';
import { sendMaterialEnquiryList } from '../../../shared/api/marketplace.api';
import { UNANSWERED_MESSAGE } from '../../../shared/api/api-origin';
import { ApiError } from '../../../shared/api/problem';
import {
  DEFAULT_PLACE,
  getStoredPlace,
  useSelectedPlace,
} from '../../../shared/stores/location.store';
import {
  effectiveSessionStaffRoles,
  getSession,
  useSession,
} from '../../../shared/stores/session.store';
import { EnquiryListItem, quantityBoxId } from '../components/EnquiryListItem';
import { EmptyList, LoadError, Loading, UndoLine } from '../components/EnquiryListStates';
import { EnquiryShops } from '../components/EnquiryShops';
import { EnquirySendFields, SendColumn } from '../components/EnquirySendFields';
import { EnquirySent, type SentList } from '../components/EnquirySent';
import {
  type EnquiryItem,
  readEnquiryList,
  reconcilePick,
  removeFromEnquiryList,
  restoreEnquiryList,
  restorePick,
  setEnquiryQuantity,
  type ShopPick,
  shopsFor,
  useEnquiryList,
  writeEnquiryList,
} from '../enquiry-list';
import { useListCatalogue } from '../use-list-catalogue';

export const meta: MetaFunction = () => [{ title: 'Your list — Buy N Build' }];

const LIMIT_WORDS =
  'You can ask 20 shops a day, and you have reached that. Try again tomorrow. Your list is saved.';
/** The usual words say to check first. Here a second send is safe, and the website has nowhere to check. */
const NO_ANSWER_WORDS =
  'No answer came back. You can send again: no shop gets the same enquiry twice.';
const NOT_SAVED = 'Your browser would not save that change.';

/**
 * "Your list": the materials a buyer collected, sent once to up to five shops,
 * which call back with a price. Public to read; sending needs sign-in.
 */
export function EnquiryListPage() {
  const isOrdering = useMaterialsOrdering();
  const session = useSession();
  const items = useEnquiryList();
  const place = useSelectedPlace();
  const { pincode } = place;
  // Shops near a place nobody chose would get the buyer's number from far away.
  const hasPlace = place !== DEFAULT_PLACE;

  const codes = (items ?? []).map((item) => item.skuCode);
  const codesKey = [...codes].sort().join(',');

  const [pick, setPick] = useState<ShopPick | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [refusal, setRefusal] = useState('');
  const [notice, setNotice] = useState('');
  const [sent, setSent] = useState<SentList | null>(null);
  const [undo, setUndo] = useState<{
    words: string;
    before: EnquiryItem[];
    pick: ShopPick | null;
    /** Who was signed in: their list is not offered back once they are not. */
    account: string | undefined;
  } | null>(null);
  const [isPlacing, setIsPlacing] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  if (undo && undo.account !== session?.user.id) setUndo(null);
  /** The place and ticks on screen when Send opened the sign-in dialog. */
  const askedFor = useRef({ pincode: '', shops: '' });

  const { here, products, loadError, retry } = useListCatalogue(codesKey, pincode);
  const isCovered = here !== null && codes.every((code) => here.codes.includes(code));

  const listed = (items ?? []).filter((item) => products.has(item.skuCode));
  const shops = isCovered && hasPlace ? shopsFor(here.rows, listed) : null;

  // Only a full answer may change the ticks: a partial one would drop shops.
  const current = shops === null ? pick : reconcilePick(pick, pincode, shops, listed);
  if (current !== pick) setPick(current);

  const shopById = new Map((shops ?? []).map((shop) => [shop.id, shop]));
  const ordered = (current?.order ?? []).flatMap((id) => shopById.get(id) ?? []);
  const picked = (current?.picked ?? []).filter((id) => shopById.has(id));
  const pickedShops = ordered.filter((shop) => picked.includes(shop.id));
  const unsold =
    pickedShops.length === 0
      ? []
      : listed.filter((item) => !pickedShops.some((shop) => shop.codes.includes(item.skuCode)));

  const dropDraft = (skuCode: string) =>
    setDrafts((all) =>
      Object.fromEntries(Object.entries(all).filter(([code]) => code !== skuCode)),
    );

  const changeQuantity = (skuCode: string, quantity: number | null) => {
    dropDraft(skuCode);
    setRefusal(setEnquiryQuantity(skuCode, quantity) ? '' : NOT_SAVED);
  };

  const offerUndo = (words: string, before: EnquiryItem[]) =>
    setUndo({ words, before, pick: current, account: session?.user.id });

  const remove = (skuCode: string) => {
    const before = readEnquiryList();
    if (!removeFromEnquiryList([skuCode])) return setRefusal(NOT_SAVED);
    dropDraft(skuCode);
    offerUndo(`${products.get(skuCode)?.name ?? skuCode} removed.`, before);
  };

  const clear = () => {
    const before = readEnquiryList();
    if (!writeEnquiryList([])) return setRefusal(NOT_SAVED);
    setDrafts({});
    offerUndo('Your list is cleared.', before);
  };

  const send = async () => {
    // Read again: signing in as somebody else empties the list.
    const onList = readEnquiryList().filter((item) => products.has(item.skuCode));
    if (onList.length === 0 || picked.length === 0) return;
    setIsSending(true);
    setRefusal('');
    setNotice('');
    try {
      const result = await sendMaterialEnquiryList({
        pincode,
        sellerIds: picked,
        items: onList.map(({ skuCode, quantity }) =>
          quantity === null ? { skuCode } : { skuCode, quantity },
        ),
        ...(message.trim() ? { message: message.trim() } : {}),
      });
      setSent({
        result,
        shopNames: new Map(ordered.map((shop) => [shop.id, shop.name])),
        productNames: new Map([...products].map(([code, product]) => [code, product.name])),
      });
      removeFromEnquiryList(result.shops.flatMap((shop) => [...shop.sent, ...shop.alreadyAsked]));
      setUndo(null);
      setMessage('');
      // A shop that could not take it is not asked again without a fresh tick.
      setPick(
        (was) =>
          was && { ...was, picked: was.picked.filter((id) => !result.unavailable.includes(id)) },
      );
      const reached = result.shops.filter((shop) => shop.sent.length > 0).length;
      if (reached > 0)
        setNotice(`Your list was sent to ${reached} ${reached === 1 ? 'shop' : 'shops'}.`);
    } catch (error) {
      setRefusal(
        error instanceof ApiError && error.code === 'ENQUIRY_DAILY_LIMIT'
          ? LIMIT_WORDS
          : !(error instanceof Error)
            ? 'Could not send your list.'
            : error.message === UNANSWERED_MESSAGE
              ? NO_ANSWER_WORDS
              : error.message,
      );
      retry();
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const wrong = listed.find((item) => drafts[item.skuCode] !== undefined);
    if (wrong) {
      document.getElementById(quantityBoxId(wrong.skuCode))?.focus();
      return;
    }
    if (session) return void send();
    askedFor.current = { pincode, shops: [...picked].sort().join() };
    setIsSigningIn(true);
  };

  const signedIn = () => {
    setIsSigningIn(false);
    // Head admins have the cart, not the list.
    if (effectiveSessionStaffRoles(getSession()).includes('head_admin')) return;
    // Never by itself to another place, or to other ticks, than when Send was pressed.
    if (getStoredPlace().pincode !== askedFor.current.pincode) {
      setRefusal('Your place changed. Check the shops, then send.');
      return;
    }
    // A list emptied by this sign-in has no ticks left, and nothing to say.
    if (picked.length > 0 && [...picked].sort().join() !== askedFor.current.shops) {
      setRefusal('The ticked shops changed. Check them, then send.');
      return;
    }
    void send();
  };

  if (items !== null && isOrdering) return <Navigate to="/materials" replace />;

  const isEmpty = items !== null && items.length === 0;

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 md:px-8">
      <p role="status" className="sr-only">
        {isSending ? 'Sending your list' : notice}
      </p>

      {sent ? (
        <EnquirySent
          sent={sent}
          remaining={items?.length ?? 0}
          onBack={() => {
            setSent(null);
            setNotice('');
          }}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1
              ref={heading}
              tabIndex={-1}
              className="font-heading text-2xl font-black text-slate-900"
            >
              Your list
            </h1>
            {!isEmpty && items !== null && (
              <button
                type="button"
                onClick={clear}
                className="-mr-3 min-h-11 rounded-lg px-3 text-sm font-bold text-slate-700 underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {undo && (
            <UndoLine
              undo={undo}
              onUndo={() => {
                restoreEnquiryList(undo.before);
                setPick(restorePick(undo.pick, current));
                setUndo(null);
                heading.current?.focus();
              }}
            />
          )}

          {items === null ? (
            <Loading />
          ) : isEmpty ? (
            <EmptyList />
          ) : (
            <>
              <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-700">
                {hasPlace ? `Near ${pincode}` : 'Where do you want these?'}
                <button
                  type="button"
                  onClick={() => setIsPlacing(true)}
                  className="min-h-11 rounded-lg px-2 font-bold text-primary underline cursor-pointer"
                >
                  {hasPlace ? 'Change' : 'Enter your pincode'}
                </button>
              </p>

              {loadError !== '' && !isCovered ? (
                <LoadError message={loadError} onRetry={retry} />
              ) : here === null ? (
                <Loading />
              ) : (
                <form
                  onSubmit={handleSubmit}
                  // Only a button sends: Enter in a box or on a tick would submit the form.
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
                      event.preventDefault();
                    }
                  }}
                  noValidate
                  className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]"
                >
                  <ul className="space-y-3">
                    {items.map((item) => (
                      <li key={item.skuCode}>
                        <EnquiryListItem
                          item={item}
                          product={
                            products.get(item.skuCode) ??
                            (here.codes.includes(item.skuCode) ? null : undefined)
                          }
                          draft={drafts[item.skuCode]}
                          pincode={hasPlace ? pincode : null}
                          onQuantity={(quantity) => changeQuantity(item.skuCode, quantity)}
                          onDraft={(text) => setDrafts((all) => ({ ...all, [item.skuCode]: text }))}
                          onRemove={() => remove(item.skuCode)}
                        />
                      </li>
                    ))}
                  </ul>

                  <SendColumn>
                    {!hasPlace ? (
                      <p className="text-sm font-semibold text-slate-700">
                        Enter your pincode to see the shops that can price these.
                      </p>
                    ) : shops === null ? (
                      <Loading />
                    ) : shops.length === 0 ? (
                      <p className="text-sm font-semibold text-slate-700">
                        No shop near {pincode} sells anything on your list yet. Try another pincode.
                      </p>
                    ) : (
                      <>
                        <EnquiryShops
                          shops={ordered}
                          picked={picked}
                          itemCount={listed.length}
                          onToggle={(id) => {
                            setRefusal('');
                            if (current) {
                              setPick({
                                ...current,
                                picked: picked.includes(id)
                                  ? picked.filter((other) => other !== id)
                                  : [...picked, id],
                              });
                            }
                          }}
                        />
                        <EnquirySendFields
                          unsold={unsold.map(
                            (item) => products.get(item.skuCode)?.name ?? item.skuCode,
                          )}
                          pickedNames={pickedShops.map((shop) => shop.name)}
                          message={message}
                          onMessage={setMessage}
                          isSending={isSending}
                          isSignedIn={Boolean(session)}
                        />
                      </>
                    )}
                    {refusal !== '' && (
                      <p
                        role="alert"
                        className="rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-900"
                      >
                        {refusal}
                      </p>
                    )}
                  </SendColumn>
                </form>
              )}
            </>
          )}
        </>
      )}

      <LocationPickerModal isOpen={isPlacing} onClose={() => setIsPlacing(false)} />
      <SignInDialog
        isOpen={isSigningIn}
        onClose={() => setIsSigningIn(false)}
        title="Sign in to send your list"
        onSignedIn={signedIn}
      />
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default EnquiryListPage;
