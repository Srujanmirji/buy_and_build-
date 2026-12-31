import { useEffect, useMemo, useState } from 'react';
import type { AdminUser, StaffRole } from '@buybuild/contracts/types';
import {
  fetchAdminUsers,
  setUserBlocked,
  setUserDisabled,
  setUserDriver,
  setUserStaffRoles,
  setUserVerifier,
} from '../admin.api';
import { useUrlFilter } from '../../../shared/hooks/use-url-filter';
import { ReasonDialog } from './ReasonDialog';
import { getStaffCapabilities, STAFF_ROLE_LIST, STAFF_ROLE_META } from '../staff-permissions';

const ROLE_LABEL: Record<string, string> = {
  buyer: 'Buyer',
  agent: 'Referral agent',
  admin: 'Admin',
  driver: 'Driver',
  verifier: 'Verification team',
};

const ROLE_FILTERS = [
  { id: '', label: 'Everyone' },
  { id: 'staff', label: 'Staff' },
  { id: 'buyer', label: 'Buyers' },
  { id: 'agent', label: 'Referral agents' },
  { id: 'driver', label: 'Drivers' },
  { id: 'verifier', label: 'Verification team' },
  { id: 'admin', label: 'Admins' },
  { id: 'blocked', label: 'Blocked accounts' },
  { id: 'disabled', label: 'Disabled accounts' },
];

export function UsersManager({
  staffRoles = ['head_admin'],
}: {
  staffRoles?: readonly StaffRole[];
}) {
  const caps = useMemo(() => getStaffCapabilities(staffRoles), [staffRoles]);
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useUrlFilter(
    'role',
    '',
    ROLE_FILTERS.map((filter) => filter.id),
  );
  const [busyId, setBusyId] = useState('');

  // Inline dialogs / drawers per row
  const [blockingUserId, setBlockingUserId] = useState<string | null>(null);
  const [blockReason, setBlockReason] = useState('');
  const [disabling, setDisabling] = useState<AdminUser | null>(null);
  const [editingRolesUserId, setEditingRolesUserId] = useState<string | null>(null);
  const [draftRoles, setDraftRoles] = useState<StaffRole[]>([]);

  // Filtered on the server: the list is capped, so filtering the page that came
  // back would miss everyone older than it.
  const listFilter = useMemo(
    () =>
      roleFilter === 'blocked' || roleFilter === 'disabled'
        ? { status: roleFilter }
        : { role: roleFilter },
    [roleFilter],
  );

  // The search box waits for a pause in typing before asking the server.
  useEffect(() => {
    const id = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(id);
  }, [search]);

  useEffect(() => {
    let isCurrent = true;

    fetchAdminUsers({ q: query, ...listFilter })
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
  }, [query, listFilter]);

  const reload = async () => {
    setUsers(await fetchAdminUsers({ q: query, ...listFilter }));
  };

  /** True once the change is saved, even if re-reading the list then fails. */
  const change = async (user: AdminUser, request: () => Promise<unknown>) => {
    setBusyId(user.id);
    setError('');
    let isSaved = false;
    try {
      await request();
      isSaved = true;
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not change this account.');
    } finally {
      setBusyId('');
    }
    return isSaved;
  };

  const restore = (user: AdminUser) => change(user, () => setUserDisabled(user.id, false));

  // A refusal is thrown, so the dialog shows it and keeps what was typed.
  const confirmDisable = async (user: AdminUser, reason: string) => {
    await setUserDisabled(user.id, true, reason);
    setError('');
    // Saved by now, so a failed re-read is the page's to report, not the dialog's.
    // The row stays enabled throughout: a disabled button could not take focus back.
    await reload().catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : 'Could not load accounts.');
    });
    setDisabling(null);
  };

  const toggleVerifier = (user: AdminUser) => {
    const grant = user.role !== 'verifier';
    const who = `${user.fullName ?? 'Unnamed'} (${user.phone})`;
    const question = grant
      ? `Make ${who} a verifier? They will be able to open applicants’ identity documents.`
      : `Remove ${who} from the verification team?`;
    if (!window.confirm(question)) return;
    void change(user, () => setUserVerifier(user.id, grant));
  };

  const toggleDriver = (user: AdminUser) => {
    const grant = user.role !== 'driver';
    void change(user, () => setUserDriver(user.id, grant));
  };

  const submitBlock = async (user: AdminUser) => {
    const trimmed = blockReason.trim();
    if (trimmed.length < 3) {
      setError('Please enter a reason (at least 3 characters) to block this account.');
      return;
    }
    const isSaved = await change(user, () =>
      setUserBlocked(user.id, { isBlocked: true, reason: trimmed }),
    );
    if (!isSaved) return;
    setBlockingUserId(null);
    setBlockReason('');
  };

  const handleUnblock = (user: AdminUser) =>
    change(user, () => setUserBlocked(user.id, { isBlocked: false }));

  const openRoleEditor = (user: AdminUser) => {
    const current = user.staffRoles ?? (user.role === 'admin' ? ['head_admin'] : user.role === 'verifier' ? ['verifier'] : []);
    setDraftRoles([...current]);
    setEditingRolesUserId(user.id);
  };

  const toggleDraftRole = (role: StaffRole) => {
    setDraftRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role],
    );
  };

  const saveStaffRoles = async (user: AdminUser) => {
    if (await change(user, () => setUserStaffRoles(user.id, draftRoles))) {
      setEditingRolesUserId(null);
    }
  };

  return (
    <div className="space-y-6" data-testid="users-manager">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
          Accounts
        </h2>
        <p className="text-xs text-slate-600 font-medium mt-1">
          Marketplace blocks stop posting, orders and reveals while allowing invoice reads and
          support tickets. Disabling signs the account out immediately (Head Admin only).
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
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by name or phone"
          aria-label="Search accounts"
          className="min-h-11 flex-1 min-w-[220px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 placeholder:text-slate-400"
        />

        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          {ROLE_FILTERS.map((filter) => (
            <button
              key={filter.id}
              type="button"
              onClick={() => setRoleFilter(filter.id, { preventScrollReset: true })}
              className={`min-h-11 px-3 py-1.5 rounded-full cursor-pointer transition border ${
                roleFilter === filter.id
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
        <p role="status" className="py-16 text-center text-sm font-bold text-slate-600">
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
          {/* Below lg each account is a card: seven columns do not fit a phone. */}
          <table className="block lg:table w-full text-left text-xs">
            <thead className="hidden lg:table-header-group text-[10px] uppercase tracking-wider text-slate-600 font-bold border-b border-slate-100">
              <tr>
                <th className="px-5 py-3">Account</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Activity</th>
                <th className="px-5 py-3">Joined</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="block lg:table-row-group divide-y divide-slate-100">
              {users.map((user) => {
                const userStaffRoles = user.staffRoles ?? [];
                const isStaffAccount =
                  userStaffRoles.length > 0 || user.role === 'admin' || user.role === 'verifier';
                const isHeadAdminAccount =
                  Boolean(user.isProtectedHeadAdmin) || userStaffRoles.includes('head_admin');
                const isBlocked = Boolean(user.blockedAt);

                return (
                  <tr key={user.id} className="block lg:table-row px-4 py-3 lg:p-0">
                    <td className="block lg:table-cell py-1 lg:px-5 lg:py-3">
                      <p className="font-bold text-slate-900">{user.fullName ?? 'Unnamed'}</p>
                      <p className="text-[11px] text-slate-600 font-semibold">{user.phone}</p>
                      {user.city && (
                        <p className="text-[11px] text-slate-600 font-medium">{user.city}</p>
                      )}
                      {user.isProtectedHeadAdmin && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-50 text-indigo-800 border border-indigo-200">
                          Protected Owner
                        </span>
                      )}
                    </td>
                    <td className="block lg:table-cell py-1 lg:px-5 lg:py-3 font-semibold text-slate-700">
                      {userStaffRoles.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {userStaffRoles.map((sr) => (
                            <span
                              key={sr}
                              className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-200"
                            >
                              {STAFF_ROLE_META[sr].shortLabel}
                            </span>
                          ))}
                        </div>
                      ) : (
                        ROLE_LABEL[user.role] ?? user.role
                      )}
                    </td>
                    <td className="block lg:table-cell py-1 lg:px-5 lg:py-3 font-semibold text-slate-600">
                      {user.listingCount + user.providerCount + user.orderCount === 0 ? (
                        <span className="text-slate-600">Nothing yet</span>
                      ) : (
                        <ActivitySummary user={user} />
                      )}
                    </td>
                    <td className="block lg:table-cell py-1 lg:px-5 lg:py-3 font-semibold text-slate-600">
                      <span className="lg:hidden">Joined </span>
                      {new Date(user.createdAt).toLocaleDateString('en-IN')}
                    </td>
                    <td className="block lg:table-cell py-1 lg:px-5 lg:py-3 space-y-1">
                      <StatusBadge user={user} />
                      {user.blockedReason && (
                        <p className="text-[10px] text-amber-800 max-w-[180px] truncate" title={user.blockedReason}>
                          {user.blockedReason}
                        </p>
                      )}
                    </td>
                    <td className="block lg:table-cell py-1 lg:px-5 lg:py-3 lg:text-right">
                      <div className="flex flex-wrap lg:justify-end lg:-my-2 gap-x-5 lg:gap-x-3">
                        {caps.canManageStaffRoles && (
                          <button
                            type="button"
                            onClick={() => openRoleEditor(user)}
                            disabled={busyId === user.id}
                            className="min-h-11 min-w-11 text-xs lg:text-[11px] font-bold cursor-pointer bg-transparent border-none text-indigo-700 hover:text-indigo-900 disabled:opacity-50"
                          >
                            Staff roles
                          </button>
                        )}

                        {caps.canManageStaffRoles &&
                          (user.role === 'buyer' || user.role === 'verifier') && (
                            <button
                              type="button"
                              onClick={() => toggleVerifier(user)}
                              disabled={busyId === user.id}
                              className="min-h-11 min-w-11 text-xs lg:text-[11px] font-bold cursor-pointer bg-transparent border-none text-slate-600 hover:text-brand-ink disabled:opacity-50"
                            >
                              {user.role === 'verifier' ? 'Remove verifier' : 'Make verifier'}
                            </button>
                          )}

                        {caps.canAssignDriver &&
                          (user.role === 'buyer' || user.role === 'driver') &&
                          !isStaffAccount && (
                            <button
                              type="button"
                              onClick={() => void toggleDriver(user)}
                              disabled={busyId === user.id}
                              className="min-h-11 min-w-11 text-xs lg:text-[11px] font-bold cursor-pointer bg-transparent border-none text-slate-600 hover:text-brand-ink disabled:opacity-50"
                            >
                              {user.role === 'driver' ? 'Remove driver' : 'Make driver'}
                            </button>
                          )}

                        {caps.canBlockUser && !isStaffAccount && (
                          isBlocked ? (
                            <button
                              type="button"
                              onClick={() => void handleUnblock(user)}
                              disabled={busyId === user.id}
                              className="min-h-11 min-w-11 text-xs lg:text-[11px] font-bold cursor-pointer bg-transparent border-none text-emerald-700 hover:text-emerald-900 disabled:opacity-50"
                            >
                              Unblock
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setBlockingUserId(user.id);
                                setBlockReason('');
                              }}
                              disabled={busyId === user.id}
                              className="min-h-11 min-w-11 text-xs lg:text-[11px] font-bold cursor-pointer bg-transparent border-none text-amber-700 hover:text-amber-900 disabled:opacity-50"
                            >
                              Block
                            </button>
                          )
                        )}

                        {caps.canDisableUser && !isHeadAdminAccount && !(user.isDeleted && user.disabledAt !== null) && (
                          <button
                            type="button"
                            onClick={() =>
                              user.disabledAt === null ? setDisabling(user) : void restore(user)
                            }
                            disabled={busyId === user.id}
                            className={`min-h-11 min-w-11 text-xs lg:text-[11px] font-bold cursor-pointer bg-transparent border-none disabled:opacity-50 ${
                              user.disabledAt === null
                                ? 'text-slate-600 hover:text-rose-700'
                                : 'text-emerald-700 hover:text-emerald-900'
                            }`}
                          >
                            {user.disabledAt === null ? 'Disable' : 'Restore'}
                          </button>
                        )}
                      </div>

                      {blockingUserId === user.id && (
                        <div className="mt-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-left space-y-2">
                          <label className="block text-[11px] font-bold text-amber-950">
                            Block reason (shown to user)
                            <input
                              type="text"
                              value={blockReason}
                              onChange={(e) => setBlockReason(e.target.value)}
                              placeholder="e.g. Spam listings reported by buyers"
                              className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                            />
                          </label>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setBlockingUserId(null)}
                              className="min-h-11 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white border border-slate-200 text-slate-600 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void submitBlock(user)}
                              disabled={busyId === user.id}
                              className="min-h-11 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-700 text-white border-none cursor-pointer disabled:opacity-50"
                            >
                              Confirm block
                            </button>
                          </div>
                        </div>
                      )}

                      {editingRolesUserId === user.id && (
                        <div className="mt-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-left space-y-2 max-w-md ml-auto">
                          <p className="text-[11px] font-black text-slate-800">
                            Assign console roles for {user.fullName ?? user.phone}
                          </p>
                          <div className="space-y-1.5">
                            {STAFF_ROLE_LIST.map((meta) => {
                              const checked = draftRoles.includes(meta.id);
                              const lockedOwner =
                                user.isProtectedHeadAdmin && meta.id === 'head_admin';
                              return (
                                <label
                                  key={meta.id}
                                  className="flex items-start gap-2 text-[11px] cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={lockedOwner}
                                    onChange={() => toggleDraftRole(meta.id)}
                                    className="mt-0.5"
                                  />
                                  <span>
                                    <strong className="text-slate-900">{meta.label}</strong>
                                    <span className="block text-[10px] text-slate-600">
                                      {meta.description}
                                    </span>
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setEditingRolesUserId(null)}
                              className="min-h-11 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white border border-slate-200 text-slate-600 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void saveStaffRoles(user)}
                              disabled={busyId === user.id}
                              className="min-h-11 px-3 py-1 rounded-lg text-[11px] font-bold bg-brand-ink text-white border-none cursor-pointer disabled:opacity-50"
                            >
                              Save roles
                            </button>
                          </div>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ReasonDialog
        isOpen={disabling !== null}
        title="Disable this account"
        description={`${disabling?.fullName ?? 'Unnamed'} (${disabling?.phone ?? ''}) will be signed out at once and cannot sign in, and nobody new is given their number. Any property listings and service pages stay on the site until they are taken down.`}
        reasonLabel="Reason, kept in the audit log"
        confirmLabel="Disable account"
        minLength={3}
        maxLength={500}
        onConfirm={(reason) => (disabling ? confirmDisable(disabling, reason) : Promise.resolve())}
        onClose={() => setDisabling(null)}
      />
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
  if (user.isDeleted || user.disabledAt !== null) {
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black border bg-rose-50 text-rose-800 border-rose-200">
        {user.isDeleted ? 'Deleted' : 'Disabled'}
      </span>
    );
  }

  if (user.blockedAt) {
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black border bg-amber-100 text-amber-900 border-amber-300">
        Blocked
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
