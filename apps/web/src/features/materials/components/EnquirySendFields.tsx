import { type ReactNode, useEffect, useRef, useState } from 'react';
import { names } from './EnquireDialog';

const MESSAGE_MAX = 500;

interface EnquirySendFieldsProps {
  /** Names of listed products that no ticked shop sells. */
  unsold: string[];
  pickedNames: string[];
  message: string;
  onMessage: (message: string) => void;
  isSending: boolean;
  isSignedIn: boolean;
}

/** Below the shops: the note, who gets the buyer's number, and Send. */
export function EnquirySendFields({
  unsold,
  pickedNames,
  message,
  onMessage,
  isSending,
  isSignedIn,
}: EnquirySendFieldsProps) {
  const count = pickedNames.length;

  return (
    <>
      {unsold.length > 0 && (
        <p className="text-xs font-semibold text-slate-700">
          Nobody you picked sells: {names(unsold)}.
        </p>
      )}
      <label className="block space-y-1 text-xs font-black text-slate-900">
        <span>
          Anything else? <span className="font-semibold text-slate-600">(optional)</span>
        </span>
        <textarea
          rows={3}
          maxLength={MESSAGE_MAX}
          value={message}
          onChange={(event) => onMessage(event.target.value)}
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900"
        />
      </label>
      <p className="text-xs font-semibold text-slate-600">
        {count > 0 && `Your name and phone number go to ${names(pickedNames)}. `}
        Shops call you with a price. You pay nothing here.
      </p>
      {count === 0 && (
        <p id="list-send-why" className="text-xs font-semibold text-slate-600">
          Pick at least one shop to send your list.
        </p>
      )}
      <button
        type="submit"
        disabled={isSending || count === 0}
        aria-describedby={count === 0 ? 'list-send-why' : undefined}
        className="min-h-11 w-full rounded-2xl bg-primary-container px-4 text-sm font-black text-on-primary-container cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSending
          ? 'Sending…'
          : count === 0
            ? 'Send'
            : `${isSignedIn ? 'Send' : 'Sign in and send'} to ${count} ${count === 1 ? 'shop' : 'shops'}`}
      </button>
    </>
  );
}

/** Stays beside the items while scrolling, unless it is too tall to be seen whole. */
export function SendColumn({ children }: { children: ReactNode }) {
  const column = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(false);

  useEffect(() => {
    // 96px: the top offset it sticks at.
    const measure = () => setFits((column.current?.offsetHeight ?? 0) <= window.innerHeight - 96);
    measure();
    window.addEventListener('resize', measure);
    // "Show all shops" makes it taller without this component rendering again.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    if (column.current) observer?.observe(column.current);
    return () => {
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, []);

  return (
    <div ref={column} className={`space-y-4 ${fits ? 'lg:sticky lg:top-24' : ''}`}>
      {children}
    </div>
  );
}
