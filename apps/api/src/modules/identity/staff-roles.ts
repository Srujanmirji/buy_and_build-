import type { StaffRole } from '@buybuild/contracts/types';

import { STAFF_ROLE_VALUES } from './identity.schema.js';
import { indianMobileOrRefuse } from './identity.service.js';

export const ALL_STAFF_ROLES: readonly StaffRole[] = STAFF_ROLE_VALUES;

const VALID_ROLES = new Set<string>(STAFF_ROLE_VALUES);

export function isStaffRole(value: unknown): value is StaffRole {
  return typeof value === 'string' && VALID_ROLES.has(value);
}

/**
 * Parses `HEAD_ADMIN_PHONES` (comma-separated Indian mobile numbers, e.g.
 * `"90191 54735"` or `"+919019154735"`) into unique E.164 `+91XXXXXXXXXX`
 * strings. Fails loudly on malformed numbers so a typo never silently drops
 * the owner's protected Head Admin account.
 */
export function parseHeadAdminPhones(raw: string | undefined): string[] {
  if (!raw || raw.trim() === '') return [];
  const seen = new Set<string>();
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    seen.add(indianMobileOrRefuse(trimmed));
  }
  return [...seen];
}

/**
 * Computes the effective staff roles for a user by merging rows from
 * `identity.staff_roles` with legacy `users.role` (`admin` -> `head_admin`,
 * `verifier` -> `verifier`) and protected `HEAD_ADMIN_PHONES`.
 */
export function effectiveStaffRoles(
  user: {
    phone?: string;
    role: 'buyer' | 'agent' | 'admin' | 'driver' | 'verifier';
    staffRoles?: readonly StaffRole[];
  },
  protectedHeadAdminPhones: readonly string[] = [],
): StaffRole[] {
  const roles = new Set<StaffRole>();
  if (user.staffRoles) {
    for (const r of user.staffRoles) {
      if (isStaffRole(r)) roles.add(r);
    }
  }
  if (user.role === 'admin') roles.add('head_admin');
  if (user.role === 'verifier') roles.add('verifier');
  if (user.phone && protectedHeadAdminPhones.includes(user.phone)) {
    roles.add('head_admin');
  }
  return [...roles];
}

/** True when the caller is `head_admin` OR holds at least one role in `allowed`. */
export function hasAnyStaffRole(
  userRoles: readonly StaffRole[],
  allowed: readonly StaffRole[],
): boolean {
  if (userRoles.includes('head_admin')) return true;
  return allowed.some((role) => userRoles.includes(role));
}
