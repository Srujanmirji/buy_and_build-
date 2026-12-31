import type { StaffRole } from '@buybuild/contracts/types';
import type { MarketplaceIconName } from '../../shared/components/MarketplaceIcon';

export type AdminTab =
  | 'overview'
  | 'revenue'
  | 'kyc'
  | 'moderation'
  | 'abuse'
  | 'support'
  | 'listings'
  | 'ledger'
  | 'payouts'
  | 'unapplied'
  | 'referrals'
  | 'products'
  | 'bulk-products'
  | 'product-groups'
  | 'subcategory-suggestions'
  | 'brands'
  | 'localities'
  | 'deliveries'
  | 'ordering'
  | 'services'
  | 'ads'
  | 'sellers'
  | 'users'
  | 'premium'
  | 'memberships'
  | 'audit';

export interface StaffRoleMeta {
  id: StaffRole;
  label: string;
  shortLabel: string;
  description: string;
}

export const STAFF_ROLE_LIST: readonly StaffRoleMeta[] = [
  {
    id: 'head_admin',
    label: 'Head Admin (Owner)',
    shortLabel: 'Head Admin',
    description:
      'Master access: commission %, account disable, staff roles, global settings, revenue sheets & audit log.',
  },
  {
    id: 'finance',
    label: 'Finance & Payouts',
    shortLabel: 'Finance',
    description:
      'Daily/weekly/monthly/yearly revenue sheets, ledger, Cashfree refunds, seller payouts & referral payouts.',
  },
  {
    id: 'moderator',
    label: 'Moderation & Trust',
    shortLabel: 'Moderator',
    description:
      'Property listings, projects & service businesses review, abuse queue, checked agent badges, seller suspend & user block.',
  },
  {
    id: 'verifier',
    label: 'KYC & Verification',
    shortLabel: 'Verifier',
    description: 'Seller KYC, Agent KYC & RERA verification, and service provider verification.',
  },
  {
    id: 'catalogue_ops',
    label: 'Catalogue, Deliveries & Ads',
    shortLabel: 'Catalogue Ops',
    description:
      'Products, brands, bulk GST, delivery areas, deliveries, service ops, ads, seller suspend & driver role.',
  },
  {
    id: 'support',
    label: 'Customer Support',
    shortLabel: 'Support',
    description: 'Support ticket queue, service job disputes, read-only lookup & marketplace user block.',
  },
];

export const STAFF_ROLE_META: Record<StaffRole, StaffRoleMeta> = Object.fromEntries(
  STAFF_ROLE_LIST.map((r) => [r.id, r]),
) as Record<StaffRole, StaffRoleMeta>;

export interface AdminNavItemSpec {
  id: AdminTab;
  label: string;
  icon: MarketplaceIconName;
  /** Roles that may open this tab. `head_admin` is always allowed. Empty array = any staff role. */
  roles: readonly StaffRole[];
}

export interface AdminNavSectionSpec {
  id: string;
  title: string;
  items: readonly AdminNavItemSpec[];
}

export const ADMIN_NAV_SECTIONS: readonly AdminNavSectionSpec[] = [
  {
    id: 'overview_reports',
    title: 'Overview & Reports',
    items: [
      { id: 'overview', label: 'Dashboard', icon: 'grid', roles: [] },
      { id: 'revenue', label: 'Revenue Sheets', icon: 'rupee', roles: ['finance'] },
    ],
  },
  {
    id: 'queues_moderation',
    title: 'Queues & Moderation',
    items: [
      { id: 'kyc', label: 'KYC', icon: 'shield', roles: ['verifier'] },
      { id: 'moderation', label: 'Listings', icon: 'file', roles: ['moderator'] },
      { id: 'abuse', label: 'Abuse Queue', icon: 'alert', roles: ['moderator'] },
      { id: 'support', label: 'Support', icon: 'headset', roles: ['support'] },
      { id: 'listings', label: 'Find a listing', icon: 'search', roles: ['moderator', 'support'] },
    ],
  },
  {
    id: 'money_payouts',
    title: 'Money & Payouts',
    items: [
      { id: 'ledger', label: 'Ledger', icon: 'card', roles: ['finance'] },
      { id: 'payouts', label: 'Seller payouts', icon: 'bank', roles: ['finance'] },
      { id: 'unapplied', label: 'Payments to refund', icon: 'rupee', roles: ['finance'] },
      { id: 'referrals', label: 'Referrals', icon: 'rupee', roles: ['finance', 'verifier'] },
    ],
  },
  {
    id: 'catalogue_ops',
    title: 'Catalogue, Ops & Services',
    items: [
      { id: 'products', label: 'Products', icon: 'box', roles: ['catalogue_ops', 'finance'] },
      { id: 'bulk-products', label: 'Photos & details', icon: 'file', roles: ['catalogue_ops'] },
      { id: 'product-groups', label: 'Product options', icon: 'grid', roles: ['catalogue_ops'] },
      { id: 'subcategory-suggestions', label: 'Sort into sub-categories', icon: 'layers', roles: ['catalogue_ops'] },
      { id: 'brands', label: 'Brands', icon: 'tag', roles: ['catalogue_ops'] },
      { id: 'localities', label: 'Delivery areas', icon: 'truck', roles: ['catalogue_ops'] },
      { id: 'deliveries', label: 'Deliveries', icon: 'truck', roles: ['catalogue_ops', 'support'] },
      { id: 'ordering', label: 'Online ordering', icon: 'cart', roles: ['head_admin'] },
      {
        id: 'services',
        label: 'Service operations',
        icon: 'tool',
        roles: ['catalogue_ops', 'moderator', 'verifier', 'support'],
      },
      { id: 'ads', label: 'Ads', icon: 'monitor', roles: ['catalogue_ops'] },
    ],
  },
  {
    id: 'accounts_governance',
    title: 'Accounts & Governance',
    items: [
      {
        id: 'sellers',
        label: 'Sellers',
        icon: 'building',
        roles: ['finance', 'moderator', 'catalogue_ops'],
      },
      {
        id: 'users',
        label: 'Users',
        icon: 'users',
        roles: ['moderator', 'support', 'catalogue_ops'],
      },
      { id: 'premium', label: 'Premium', icon: 'crown', roles: ['head_admin'] },
      { id: 'memberships', label: 'Memberships', icon: 'crown', roles: ['support'] },
      { id: 'audit', label: 'Audit Log', icon: 'file', roles: ['head_admin'] },
    ],
  },
];

export function hasStaffRole(roles: readonly StaffRole[], allowed: readonly StaffRole[]): boolean {
  if (roles.length === 0) return false;
  if (roles.includes('head_admin')) return true;
  if (allowed.length === 0) return true;
  return allowed.some((r) => roles.includes(r));
}

export function visibleNavSections(roles: readonly StaffRole[]): AdminNavSectionSpec[] {
  return ADMIN_NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => hasStaffRole(roles, item.roles)),
  })).filter((section) => section.items.length > 0);
}

export function allowedTabsForRoles(roles: readonly StaffRole[]): AdminTab[] {
  return visibleNavSections(roles).flatMap((s) => s.items.map((i) => i.id));
}

export function resolveAdminTab(rawTab: string | null, roles: readonly StaffRole[]): AdminTab {
  const allowed = allowedTabsForRoles(roles);
  if (rawTab && (allowed as string[]).includes(rawTab)) {
    return rawTab as AdminTab;
  }
  return allowed[0] ?? 'overview';
}

export interface StaffCapabilities {
  isHeadAdmin: boolean;
  canViewRevenue: boolean;
  canEditCommission: boolean;
  canSuspendSeller: boolean;
  canDisableUser: boolean;
  canBlockUser: boolean;
  canManageStaffRoles: boolean;
  canAssignDriver: boolean;
  canEditPayoutSettings: boolean;
  canEditReferralSettings: boolean;
  canRemoveReferralAgent: boolean;
  canEditCatalogue: boolean;
  canViewAuditLog: boolean;
  canViewKyc: boolean;
  canModerateListings: boolean;
  canManageSupport: boolean;
  canCheckProviders: boolean;
}

export function getStaffCapabilities(roles: readonly StaffRole[]): StaffCapabilities {
  const isHeadAdmin = roles.includes('head_admin');
  return {
    isHeadAdmin,
    canViewRevenue: isHeadAdmin || roles.includes('finance'),
    canEditCommission: isHeadAdmin,
    canSuspendSeller: isHeadAdmin || roles.includes('moderator') || roles.includes('catalogue_ops'),
    canDisableUser: isHeadAdmin,
    canBlockUser: isHeadAdmin || roles.includes('moderator') || roles.includes('support'),
    canManageStaffRoles: isHeadAdmin,
    canAssignDriver: isHeadAdmin || roles.includes('catalogue_ops'),
    canEditPayoutSettings: isHeadAdmin,
    canEditReferralSettings: isHeadAdmin,
    canRemoveReferralAgent: isHeadAdmin,
    canEditCatalogue: isHeadAdmin || roles.includes('catalogue_ops'),
    canViewAuditLog: isHeadAdmin,
    canViewKyc: isHeadAdmin || roles.includes('verifier'),
    canModerateListings: isHeadAdmin || roles.includes('moderator'),
    canManageSupport: isHeadAdmin || roles.includes('support'),
    canCheckProviders: isHeadAdmin || roles.includes('moderator') || roles.includes('verifier'),
  };
}
