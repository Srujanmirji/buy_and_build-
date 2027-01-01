import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { Modal } from '@buybuild/ui/Modal';
import { Skeleton } from '@buybuild/ui/Skeleton';
import type { MaterialEnquiryResult, StockingSellerList } from '@buybuild/contracts/types';
import { fetchSellersStocking, sendMaterialEnquiry } from '../../../shared/api/marketplace.api';
import { SignInDialog } from '../../../shared/components/SignInDialog';
import { useSession } from '../../../shared/stores/session.store';

/** The most sellers one enquiry can go to; the server holds the same limit. */
export const MAX_ENQUIRY_SELLERS = 5;
const MESSAGE_MAX = 500;
/** The most units one enquiry can ask for; the server holds the same limit. */
const QUANTITY_MAX = 1_000_000;

export interface EnquiryProduct {
  skuCode: string;
  name: string;
  unit: string;
}

/**
 * What the buyer is asking about.
 *
 * A product on its own lets the buyer pick which nearby sellers hear about it.
 * From a seller's card or page the seller is already chosen, with or without a
 * product.
 */
export type EnquiryTarget =
  | {
      kind: 'product';
      product: EnquiryProduct;
      /** A seller the buyer already picked on the product page: ticked to start with. */
      preselect?: string;
    }
  | { kind: 'seller'; sellerId: string; businessName: string; product?: EnquiryProduct };

interface EnquireDialogProps {
  target: EnquiryTarget | null;
  pincode: string;
  onClose: () => void;
}

type Sellers =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: StockingSellerList['items'] };

type Sending =
  | { status: 'idle' }
  | { status: 'sending' }
  | { status: 'error'; message: string }
  | { status: 'sent'; result: MaterialEnquiryResult };

/**
 * "Enquire now": the buyer's name and number go to the sellers they pick, who
 * call back with a price.
 *
 * Ordering is switched off for now, so this is how a buyer reaches a seller.
 * The buyer's number is never typed here: the server reads it from the signed-
 * in account, which is why signing in comes first. What was typed survives
 * signing in, and the enquiry goes straight after.
 */
export function EnquireDialog({ target, pincode, onClose }: EnquireDialogProps) {
  if (target === null) return null;

  // Keyed so a new target starts clean rather than keeping the last form.
  const key = target.kind === 'product' ? `p:${target.product.skuCode}` : `s:${target.sellerId}:${target.product?.skuCode ?? ''}`;
  return <EnquireForm key={`${key}:${pincode}`} target={target} pincode={pincode} onClose={onClose} />;
}

function EnquireForm({ target, pincode, onClose }: { target: EnquiryTarget; pincode: string; onClose: () => void }) {
  const ids = useId();
  const session = useSession();
  const product = target.product;
  const [sellers, setSellers] = useState<Sellers>(
    target.kind === 'seller'
      ? { status: 'ready', items: [{ id: target.sellerId, businessName: target.businessName, inStock: true }] }
      : { status: 'loading' },
  );
  const [picked, setPicked] = useState<string[]>(
    target.kind === 'seller' ? [target.sellerId] : target.preselect ? [target.preselect] : [],
  );
  const [attempt, setAttempt] = useState(0);
  const [quantity, setQuantity] = useState('');
  const [quantityError, setQuantityError] = useState('');
  const quantityBox = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState<Sending>({ status: 'idle' });
  const [isSigningIn, setIsSigningIn] = useState(false);

  useEffect(() => {
    if (target.kind !== 'product') return;
    let cancelled = false;
    setSellers({ status: 'loading' });
    fetchSellersStocking(target.product.skuCode, pincode)
      .then(({ items }) => {
        if (cancelled) return;
        setSellers({ status: 'ready', items });
        // The seller picked on the product page, when there is one: they chose.
        // Otherwise all of them, up to the limit: one with none in stock now
        // can still be asked. The server lists those in stock first.
        const chosen = target.preselect && items.some((seller) => seller.id === target.preselect);
        setPicked(
          chosen
            ? [target.preselect as string]
            : items.slice(0, MAX_ENQUIRY_SELLERS).map((seller) => seller.id),
        );
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setSellers({ status: 'error', message: error instanceof Error ? error.message : 'Could not load the sellers.' });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [target, pincode, attempt]);

  const title =
    target.kind === 'seller' ? `Enquire with ${target.businessName}` : `Enquire about ${target.product.name}`;

  const toggle = (sellerId: string) => {
    setPicked((current) =>
      current.includes(sellerId)
        ? current.filter((id) => id !== sellerId)
        : current.length >= MAX_ENQUIRY_SELLERS
          ? current
          : [...current, sellerId],
    );
    if (sending.status === 'error') setSending({ status: 'idle' });
  };

  const send = async () => {
    setSending({ status: 'sending' });
    try {
      const result = await sendMaterialEnquiry({
        pincode,
        sellerIds: picked,
        ...(product ? { skuCode: product.skuCode } : {}),
        ...(quantity === '' ? {} : { quantity: Number(quantity) }),
        ...(message.trim() ? { message: message.trim() } : {}),
      });
      setSending({ status: 'sent', result });
    } catch (error) {
      setSending({ status: 'error', message: error instanceof Error ? error.message : 'Could not send your enquiry.' });
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (picked.length === 0) {
      setSending({ status: 'error', message: 'Pick at least one seller.' });
      return;
    }
    // The box's own limits, which also catch words: it reports those as empty.
    if (quantityBox.current && !quantityBox.current.validity.valid) {
      setQuantityError(`Enter a whole number from 1 to ${QUANTITY_MAX.toLocaleString('en-IN')}, or leave it empty.`);
      quantityBox.current.focus();
      return;
    }
    if (session) void send();
    else setIsSigningIn(true);
  };

  if (sending.status === 'sent') {
    const { sentTo, alreadySent } = sending.result;
    return (
      <Modal isOpen onClose={onClose} title="Enquiry sent">
        <div className="space-y-3" role="status">
          {sentTo.length > 0 && (
            <p className="text-sm font-semibold text-slate-800">
              {names(sentTo.map((seller) => seller.businessName))} {sentTo.length === 1 ? 'has' : 'have'} your name
              and number{product ? ` and your question about ${product.name}` : ''}. Expect a call back with their
              price.
            </p>
          )}
          {alreadySent.length > 0 && (
            <p className="text-xs font-semibold text-slate-600">
              You had already asked {names(alreadySent.map((seller) => seller.businessName))}, so they were not sent it
              again.
            </p>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 w-full rounded-2xl bg-brand-ink text-sm font-black text-white cursor-pointer"
          >
            Done
          </button>
        </div>
      </Modal>
    );
  }

  const isSending = sending.status === 'sending';
  const isNobodySelling = target.kind === 'product' && sellers.status === 'ready' && sellers.items.length === 0;
  // Sellers are on screen and none is ticked. While they load, or when there
  // are none, there is nothing to pick yet.
  const needsPick = picked.length === 0 && sellers.status === 'ready' && !isNobodySelling;
  const sendLabel = needsPick
    ? 'Pick a seller to send'
    : picked.length === 0
      ? 'Loading sellers…'
      : `${session ? 'Send' : 'Sign in and send'} to ${picked.length} ${picked.length === 1 ? 'seller' : 'sellers'}`;
  // Nobody to send to: the message above says what to do instead.
  const canSend = picked.length > 0 || needsPick || sellers.status === 'loading';

  return (
    <Modal isOpen onClose={onClose} title={title}>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {target.kind === 'product' ? (
          <fieldset className="space-y-2">
            {!isNobodySelling && (
              <legend className="text-xs font-black text-slate-900">
                Sellers near {pincode} who sell this{' '}
                <span className="font-semibold text-slate-600">(pick up to {MAX_ENQUIRY_SELLERS})</span>
              </legend>
            )}
            {sellers.status === 'loading' && (
              <div role="status" aria-label="Loading sellers" className="space-y-2">
                <Skeleton variant="rectangular" className="h-11 rounded-xl" />
                <Skeleton variant="rectangular" className="h-11 rounded-xl" />
              </div>
            )}
            {sellers.status === 'error' && (
              <div role="alert" className="flex items-center justify-between gap-3 rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-900">
                {sellers.message}
                <button
                  type="button"
                  onClick={() => setAttempt((current) => current + 1)}
                  className="min-h-11 rounded-full bg-rose-900 px-3 py-1 text-[11px] font-black text-white cursor-pointer"
                >
                  Try again
                </button>
              </div>
            )}
            {sellers.status === 'ready' && sellers.items.length === 0 && (
              <p className="rounded-xl bg-slate-50 p-3 text-xs font-semibold text-slate-600">
                No seller near {pincode} sells this yet. Try another product, or change your place in the header.
              </p>
            )}
            {sellers.status === 'ready' && sellers.items.length > 0 && (
              <ul className="max-h-56 space-y-2 overflow-y-auto">
                {sellers.items.map((seller) => {
                  const isPicked = picked.includes(seller.id);
                  const isFull = !isPicked && picked.length >= MAX_ENQUIRY_SELLERS;
                  return (
                    <li key={seller.id}>
                      <label
                        className={`flex min-h-11 items-center gap-3 rounded-xl border px-3 py-2 text-sm ${
                          isPicked ? 'border-[var(--color-accent)] bg-primary-fixed/40' : 'border-slate-200'
                        } ${isFull ? 'opacity-50' : 'cursor-pointer'}`}
                      >
                        <input
                          type="checkbox"
                          checked={isPicked}
                          disabled={isFull}
                          onChange={() => toggle(seller.id)}
                          className="h-4 w-4 accent-[var(--color-accent)]"
                        />
                        <span className="flex-1 font-bold text-slate-900">{seller.businessName}</span>
                        {!seller.inStock && (
                          <span className="text-[11px] font-semibold text-slate-600">Out of stock now</span>
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </fieldset>
        ) : (
          product && (
            <p className="text-xs font-semibold text-slate-600">
              About <span className="font-black text-slate-900">{product.name}</span>
            </p>
          )
        )}

        {product && (
          <div className="space-y-1">
            <label htmlFor={`${ids}-quantity`} className="block text-xs font-black text-slate-900">
              Quantity, in {product.unit} <span className="font-semibold text-slate-600">(optional)</span>
            </label>
            <input
              ref={quantityBox}
              id={`${ids}-quantity`}
              type="number"
              inputMode="numeric"
              min={1}
              max={QUANTITY_MAX}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              // On every key: clearing words the box cannot read changes no value.
              onInput={() => setQuantityError('')}
              aria-invalid={quantityError ? true : undefined}
              aria-describedby={quantityError ? `${ids}-quantity-error` : undefined}
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 aria-[invalid=true]:border-error"
            />
            {quantityError && (
              <p id={`${ids}-quantity-error`} role="alert" className="text-xs font-bold text-error">
                {quantityError}
              </p>
            )}
          </div>
        )}

        <div className="space-y-1">
          <label htmlFor={`${ids}-message`} className="block text-xs font-black text-slate-900">
            Anything else? <span className="font-semibold text-slate-600">(optional)</span>
          </label>
          <textarea
            id={`${ids}-message`}
            rows={3}
            maxLength={MESSAGE_MAX}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="When you need it, grade or size, site location…"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-600"
          />
        </div>

        {!isNobodySelling && (
          <p className="text-[11px] font-semibold text-slate-600">
            Sending shares your name and phone number with the {picked.length === 1 ? 'seller' : 'sellers'} you picked, so
            they can call you with a price.
          </p>
        )}

        {sending.status === 'error' && (
          <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-900">
            {sending.message}
          </p>
        )}

        {needsPick && (
          <p id="enquire-why" className="text-xs font-semibold text-slate-600">
            Pick at least one seller to send your enquiry.
          </p>
        )}

        {canSend && (
          <button
            type="submit"
            disabled={isSending || picked.length === 0}
            aria-describedby={needsPick ? 'enquire-why' : undefined}
            className="min-h-11 w-full rounded-2xl bg-[var(--color-accent)] text-sm font-black text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSending ? 'Sending…' : sendLabel}
          </button>
        )}
      </form>

      <SignInDialog
        isOpen={isSigningIn}
        onClose={() => setIsSigningIn(false)}
        title="Sign in to send your enquiry"
        onSignedIn={() => {
          setIsSigningIn(false);
          // What they signed in for: the enquiry they already filled in.
          void send();
        }}
      />
    </Modal>
  );
}

/** "A", "A and B", "A, B and C". */
export function names(list: string[]): string {
  if (list.length <= 1) return list[0] ?? '';
  return `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;
}
