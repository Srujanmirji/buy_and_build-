import { useEffect, useState } from 'react';
import type { AdminUser } from '@buybuild/contracts/types';
import { fetchAdminUsers, setUserDisabled, setUserVerifier } from '../admin.api';

/**
 * Who is on the platform.
 *
 * This screen invented four accounts — USR-9982 and three siblings — with
 * invented transaction volumes, and offered "Suspend Account" and "Message"
 * buttons that did nothing. It also filtered by "sellers", which is not a role
 * this platform has: they are buyer, agent and admin.
 *
 * Disabling is real and takes effect at once. `users.disabled_at` was already
 * enforced in two places — sign-in refuses a disabled account, and so does
 * every request on an existing session — so there was never a window where a
 * disabled account kept working. Nothing could set it until now.
 *
 * Messaging is gone rather than reimplemented: there is no messaging system
 * behind it, and a button that looks like it sends something is worse than no
 * button.
 */
const ROLE_LABEL: Record<string, string> = {
  buyer: 'Buyer',
  // A referral agent, who earns per approved listing. Not delivery staff —
  // that word was already taken when they arrived, so they are drivers.
  agent: 'Referral agent',
  admin: 'Admin',
  driver: 'Driver',
  verifier: 'Verification team',
};

const ROLE_FILTERS = [
  { id: '', label: 'Everyone' },
  { id: 'buyer', label: 'Buyers' },
  { id: 'agent', label: 'Referral agents' },
  { id: 'driver', label: 'Drivers' },
  { id: 'verifier', label: 'Verification team' },
  { id: 'admin', label: 'Admins' },
];

export function UsersManager() {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    let isCurrent = true;

    // Re-runs on every keystroke of the filter; the query is indexed and the
    // list is capped at 100, so this stays a cheap read.
    fetchAdminUsers({ q: query, role })
      .then((found) => {
        if (!isCurrent) return;
        setUsers(found);
        setError('');
      })
      .catch((cause: unknown) => {
        if (!isCurrent) return;
        setError(cause instanceof Error ? cause.message : 'Could not load accounts.');
      });

    return () => {
      isCurrent = false;
    };
  }, [query, role]);

  const toggleDisabled = (user: AdminUser) =>
    change(user, () => setUserDisabled(user.id, user.disabledAt === null));

  const toggleVerifier = (user: AdminUser) => {
    const grant = user.role !== 'verifier';
    const who = `${user.fullName ?? 'Unnamed'} (${user.phone})`;
    const question = grant
      ? `Make ${who} a verifier? They will be able to open applicants’ identity documents.`
      : `Remove ${who} from the verification team?`;
    if (!window.confirm(question)) return;
    void change(user, () => setUserVerifier(user.id, grant));
  };

  const change = async (user: AdminUser, request: () => Promise<void>) => {
    setBusyId(user.id);
    setError('');
    try {
      await request();
      setUsers(await fetchAdminUsers({ q: query, role }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not change this account.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-6" data-testid="users-manager">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
          Accounts
        </h2>
        <p className="text-xs text-slate-500 font-medium mt-1">
          Disabling an account signs it out immediately and refuses the next sign-in.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
        >
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name or phone"
          aria-label="Search accounts"
          className="flex-1 min-w-[220px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 placeholder:text-slate-400"
        />

        <div className="flex items-center gap-2 text-xs font-bold">
          {ROLE_FILTERS.map((filter) => (
            <button
              key={filter.id}
              type="button"
              onClick={() => setRole(filter.id)}
              className={`px-3 py-1.5 rounded-full cursor-pointer transition border ${
                role === filter.id
                  ? 'bg-brand-ink text-white border-brand-ink'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      {users === null && !error && (
        <p role="status" className="py-16 text-center text-sm font-bold text-slate-500">
          Loading accounts…
        </p>
      )}

      {users?.length === 0 && (
        <div className="py-16 text-center" data-testid="users-empty">
          <p className="text-sm font-bold text-slate-700">No accounts match that.</p>
        </div>
      )}

      {users && users.length > 0 && (
        <div className="overflow-x-auto bg-white rounded-2xl border border-slate-200/90 shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="text-[10px] uppercase tracking-wider text-slate-400 font-bold border-b border-slate-100">
              <tr>
                <th className="px-5 py-3">Account</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Activity</th>
                <th className="px-5 py-3">Joined</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((user) => (
                <tr key={user.id}>
                  <td className="px-5 py-3">
                    <p className="font-bold text-slate-900">{user.fullName ?? 'Unnamed'}</p>
                    <p className="text-[11px] text-slate-500 font-semibold">{user.phone}</p>
                    {user.city && (
                      <p className="text-[11px] text-slate-400 font-medium">{user.city}</p>
                    )}
                  </td>
                  <td className="px-5 py-3 font-semibold text-slate-700">
                    {ROLE_LABEL[user.role] ?? user.role}
                  </td>
                  <td className="px-5 py-3 font-semibold text-slate-600">
                    {user.listingCount + user.providerCount + user.orderCount === 0 ? (
                      <span className="text-slate-400">Nothing yet</span>
                    ) : (
                      <ActivitySummary user={user} />
                    )}
                  </td>
                  <td className="px-5 py-3 font-semibold text-slate-500">
                    {new Date(user.createdAt).toLocaleDateString('en-IN')}
                  </td>
                  <td className="px-5 py-3">
                    <StatusBadge user={user} />
                  </td>
                  <td className="px-5 py-3 text-right space-x-3">
                    {(user.role === 'buyer' || user.role === 'verifier') && (
                      <button
                        type="button"
                        onClick={() => toggleVerifier(user)}
                        disabled={busyId === user.id}
                        className="text-[11px] font-bold cursor-pointer bg-transparent border-none text-slate-500 hover:text-brand-ink disabled:opacity-50"
                      >
                        {user.role === 'verifier' ? 'Remove verifier' : 'Make verifier'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void toggleDisabled(user)}
                      disabled={busyId === user.id}
                      className={`text-[11px] font-bold cursor-pointer bg-transparent border-none disabled:opacity-50 ${
                        user.disabledAt === null
                          ? 'text-slate-500 hover:text-rose-700'
                          : 'text-emerald-700 hover:text-emerald-900'
                      }`}
                    >
                      {user.disabledAt === null ? 'Disable' : 'Restore'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ActivitySummary({ user }: { user: AdminUser }) {
  const parts = [
    user.listingCount > 0 && `${user.listingCount} listing${user.listingCount === 1 ? '' : 's'}`,
    user.providerCount > 0 && `${user.providerCount} business${user.providerCount === 1 ? '' : 'es'}`,
    user.orderCount > 0 && `${user.orderCount} order${user.orderCount === 1 ? '' : 's'}`,
  ].filter(Boolean);

  return <>{parts.join(' · ')}</>;
}

function StatusBadge({ user }: { user: AdminUser }) {
  if (user.disabledAt !== null) {
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black border bg-rose-50 text-rose-800 border-rose-200">
        Disabled
      </span>
    );
  }

  if (!user.isOnboarded) {
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black border bg-amber-50 text-amber-800 border-amber-200">
        Onboarding
      </span>
    );
  }

  return (
    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black border bg-emerald-50 text-emerald-800 border-emerald-200">
      Active
    </span>
  );
}
