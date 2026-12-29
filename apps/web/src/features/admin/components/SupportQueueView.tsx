import { useEffect, useState } from 'react';
import type { SupportTicket } from '@buybuild/contracts/types';
import { fetchSupportTickets, respondToTicket } from '../admin.api';
import { useUrlFilters } from '../../../shared/lib/use-url-filters';

/**
 * People waiting for an answer.
 *
 * Until now the support form waited 600ms, invented a reference like
 * #TICKET-483920, showed a success screen and threw the message away. There
 * was no queue because there was nothing to queue — somebody with a payment
 * problem was handed a number and left waiting for a reply nobody could send.
 *
 * Urgent first, then oldest, so the person who has waited longest is not
 * buried under everyone who wrote in this morning.
 */
const STATUS_STYLE: Record<string, string> = {
  open: 'bg-amber-50 text-amber-900 border-amber-200',
  answered: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  closed: 'bg-slate-100 text-slate-600 border-slate-200',
};

const TICKET_FILTERS = ['all', 'open', 'urgent', 'answered', 'closed'] as const;

export function SupportQueueView({ onDecided }: { onDecided?: () => void }) {
  const [tickets, setTickets] = useState<SupportTicket[] | null>(null);
  const [error, setError] = useState('');
  const { choice, update } = useUrlFilters();
  const filter = choice('tickets', TICKET_FILTERS) ?? 'open';

  const load = () =>
    fetchSupportTickets()
      .then((found) => {
        setTickets(found);
        setError('');
      })
      .catch((cause: unknown) =>
        setError(cause instanceof Error ? cause.message : 'Could not load support tickets.'),
      );

  useEffect(() => {
    void load();
    // Loads once; called again by hand after each response.
  }, []);

  const waiting = tickets?.filter((ticket) => ticket.status === 'open').length ?? 0;
  const urgentCount =
    tickets?.filter((ticket) => ticket.status === 'open' && ticket.priority === 'urgent').length ??
    0;

  const visibleTickets = tickets?.filter((ticket) => {
    if (filter === 'open') return ticket.status === 'open';
    if (filter === 'urgent') return ticket.status === 'open' && ticket.priority === 'urgent';
    if (filter === 'answered') return ticket.status === 'answered';
    if (filter === 'closed') return ticket.status === 'closed';
    return true;
  });

  return (
    <div className="space-y-6" data-testid="support-queue-view">
      <div className="border-b border-slate-200 pb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
            Support
          </h2>
          <p className="text-xs text-slate-600 font-medium mt-1">
            {waiting === 0
              ? 'Nobody is waiting on a reply.'
              : `${waiting} ${waiting === 1 ? 'person is' : 'people are'} waiting on a reply. Urgent first, then oldest.`}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter support tickets">
          {(
            [
              ['open', `Open (${waiting})`],
              ['urgent', `Urgent (${urgentCount})`],
              ['answered', 'Answered'],
              ['closed', 'Closed'],
              ['all', 'All'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => update({ tickets: id === 'open' ? undefined : id })}
              className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer border ${
                filter === id
                  ? 'bg-brand-ink text-white border-brand-ink'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
        >
          {error}
        </div>
      )}

      {tickets === null && !error && (
        <p role="status" className="py-16 text-center text-sm font-bold text-slate-600">
          Loading the queue…
        </p>
      )}

      {tickets && tickets.length === 0 && (
        <div className="py-16 text-center" data-testid="support-queue-empty">
          <p className="text-sm font-bold text-slate-700">No support tickets yet.</p>
        </div>
      )}

      {tickets && tickets.length > 0 && visibleTickets?.length === 0 && (
        <div className="py-12 text-center bg-white rounded-2xl border border-slate-200">
          <p className="text-sm font-bold text-slate-700">No tickets match this filter.</p>
        </div>
      )}

      <ul className="space-y-3">
        {visibleTickets?.map((ticket) => (
          <TicketCard
            key={ticket.id}
            ticket={ticket}
            onRespond={async (status, note) => {
              setError('');
              try {
                await respondToTicket(ticket.id, status, note);
                onDecided?.();
                await load();
              } catch (cause) {
                setError(
                  cause instanceof Error ? cause.message : 'Could not record that response.',
                );
              }
            }}
          />
        ))}
      </ul>
    </div>
  );
}

function TicketCard({
  ticket,
  onRespond,
}: {
  ticket: SupportTicket;
  onRespond: (status: 'answered' | 'closed', note: string) => Promise<void>;
}) {
  const [note, setNote] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const respond = async (status: 'answered' | 'closed') => {
    setIsBusy(true);
    try {
      await onRespond(status, note);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <li className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
          {ticket.ticketCode}
        </span>
        {ticket.priority === 'urgent' && (
          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
            Urgent
          </span>
        )}
        <span
          className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${
            STATUS_STYLE[ticket.status] ?? STATUS_STYLE.open
          }`}
        >
          {ticket.status}
        </span>
        <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">
          {ticket.category}
        </span>
      </div>

      <div>
        <p className="font-heading font-black text-base text-slate-900">{ticket.name}</p>
        <p className="text-xs text-slate-600 font-semibold mt-0.5">
          <a href={`mailto:${ticket.email}`} className="hover:underline">
            {ticket.email}
          </a>
          {ticket.phone ? ` · ${ticket.phone}` : ''}
          {/* The phone on the account, when they were signed in — which may
              differ from the one they typed into the form. */}
          {ticket.accountPhone && ticket.accountPhone !== ticket.phone
            ? ` · account ${ticket.accountPhone}`
            : ''}
        </p>
        <p className="text-[11px] text-slate-600 font-medium mt-0.5">
          {new Date(ticket.createdAt).toLocaleString('en-IN')}
        </p>
      </div>

      <p className="text-sm text-slate-800 whitespace-pre-line bg-slate-50 rounded-xl p-3">
        {ticket.message}
      </p>

      {ticket.responseNote && (
        <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl p-3 font-semibold">
          {ticket.responseNote}
        </p>
      )}

      {ticket.status === 'open' && (
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <label
            htmlFor={`note-${ticket.id}`}
            className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block"
          >
            Your answer (the customer can read this in the app)
          </label>
          <textarea
            id={`note-${ticket.id}`}
            rows={3}
            value={note}
            maxLength={4000}
            onChange={(event) => setNote(event.target.value)}
            placeholder="We refunded the duplicate charge. It reaches your account in 5 to 7 days."
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 placeholder:text-slate-400 resize-y"
          />

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void respond('answered')}
              className="px-4 py-2 bg-brand-ink hover:bg-slate-950 disabled:opacity-60 text-white font-extrabold text-xs rounded-xl cursor-pointer border-none"
            >
              Mark answered
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void respond('closed')}
              className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
            >
              Close without reply
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
