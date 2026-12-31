import { problemError } from '../../shared/api/problem';
import { problemFrom } from '../../shared/api/problem';
import {
  zApplicationDocument,
  zAdminOverview,
  zAuditEntry,
  zAdminLedger,
  zRefund,
  zUnappliedPayment,
  zUnappliedPaymentList,
  zAdminMembershipList,
  zAdminUser,
  zAdminListingPage,
  zAdminDeliveryPage,
  zDeliverOrderResponse,
  zDispatchOrderResponse,
  zAgentApplicationReview,
  zApprovedAgent,
  zAgentRera,
  zSellerApplicationReview,
  zSupportTicket,
  zAdminOrdering,
  zAdminPremium,
  zDeliveryArea,
  zAdminSeller,
  zAdminBrand,
  zAdminProduct,
  zAdminProductGroup,
  zProductGroupSuggestion,
  zPayoutBatch,
  zPayoutDuePage,
  zPayoutSettings,
  zSellerBalance,
  zAdminProductPage,
  zAdminSubcategory,
  zSubcategorySuggestion,
  zCategory,
  zPayoutHistoryPage,
  zRevenueSheetResponse,
  zSellerStatusResult,
  zStaffRolesResult,
  zUserBlockResult,
  zUserDriverResult,
} from '@buybuild/contracts/schemas';
import type {
  AdminListingPage,
  AdminDeliveryPage,
  ExportRevenueSheetCsvData,
  GetAuditLogData,
  GetRevenueSheetData,
  ListPayoutHistoryData,
  PayoutHistoryPage,
  RevenueSheetResponse,
  SellerStatusResult,
  SetSellerStatusRequest,
  SetUserBlockedRequest,
  StaffRole,
  StaffRolesResult,
  UserBlockResult,
  UserDriverResult,
  Refund,
  RefundRequest,
  UnappliedPayment,
  AdminMembershipList,
  ApplicationDocument,
  AdminBrand,
  MergeBrandsRequest,
  SaveBrandRequest,
  PayoutBatch,
  PayoutDuePage,
  PayoutRequest,
  PayoutSettings,
  SellerBalance,
  AdminProductPage,
  SetGstRequest,
  AdminProduct,
  AdminSubcategory,
  SubcategorySuggestion,
  Category,
  SaveProductRequest,
  AdminSeller,
  AdminLedger,
  AdminUser,
  AgentApplicationReview,
  ApprovedAgent,
  AgentRera,
  SellerApplicationReview,
  SupportTicket,
  AdminOverview,
  AdminOrdering,
  AdminPremium,
  AuditEntry,
  DeliveryArea,
  AdminProductGroup,
  ProductGroupSuggestion,
  SaveProductGroupRequest,
  SetOrderingRequest,
} from '@buybuild/contracts/types';
import { apiFetch } from '../../shared/api/api-origin';

/**
 * The dashboard's figures, from the database.
 *
 * The overview previously rendered fixed numbers — ₹4.2M gross revenue, 1,248
 * verified sellers — and even carried sr-only spans so tests would pass against
 * them. An admin reading that had no way to tell it from a real reading.
 */
export async function fetchAdminOverview(): Promise<AdminOverview> {
  const response = await apiFetch('/v1/admin/overview', { credentials: 'include' });
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw problemError(response, json, 'Could not load the dashboard.');
  }

  const parsed = zAdminOverview.safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}


/**
 * A staff list, with its filters. Typed text can be a phone number, so a search
 * that carries it sends the filters in a body and keeps them out of the address.
 */
function staffList(path: string, filters: object, typed: 'q' | 'actor' = 'q'): Promise<Response> {
  const input: Record<string, string> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') input[key] = String(value);
  }

  if (input[typed]) {
    return apiFetch(`${path}/search`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      isRead: true,
    });
  }
  const query = new URLSearchParams(input).toString();
  return apiFetch(query ? `${path}?${query}` : path, { credentials: 'include' });
}

export type AuditLogFilters = NonNullable<GetAuditLogData['query']>;

/** What admins have done. Append-only server-side; this only reads it. */
export async function fetchAuditLog(filters: AuditLogFilters = {}): Promise<AuditEntry[]> {
  const response = await staffList(
    '/v1/admin/audit-log',
    { ...filters, offset: filters.offset || undefined },
    'actor',
  );
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw problemError(response, json, 'Could not load the audit log.');
  }

  if (!Array.isArray(json)) throw new Error('The server returned an unexpected response.');

  const entries: AuditEntry[] = [];
  for (const entry of json) {
    const parsed = zAuditEntry.safeParse(entry);
    if (!parsed.success) throw new Error('The server returned an unexpected response.');
    entries.push(parsed.data);
  }
  return entries;
}

export async function fetchDeliveryAreas(): Promise<DeliveryArea[]> {
  const response = await apiFetch('/v1/admin/delivery-areas', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load delivery areas.');

  const json: unknown = await response.json();
  if (!Array.isArray(json)) throw new Error('The server returned an unexpected response.');

  return json.map((area) => {
    const parsed = zDeliveryArea.safeParse(area);
    if (!parsed.success) throw new Error('The server returned an unexpected response.');
    return parsed.data;
  });
}

export async function setDeliveryArea(
  pincode: string,
  input: { baseFeePaise: number; freeAbovePaise: number | null; isServiceable: boolean },
): Promise<DeliveryArea> {
  const response = await apiFetch(`/v1/admin/delivery-areas/${pincode}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not save this delivery area.');

  const parsed = zDeliveryArea.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function clearDeliveryArea(pincode: string): Promise<void> {
  const response = await apiFetch(`/v1/admin/delivery-areas/${pincode}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!response.ok) throw await problemFrom(response, 'Could not remove this delivery area.');
}

export async function fetchAdminPremium(): Promise<AdminPremium> {
  const response = await apiFetch('/v1/admin/premium', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load membership settings.');

  const parsed = zAdminPremium.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function saveAdminPremium(input: {
  isEnabled: boolean;
  pricePaise: number;
  freeTrialMonths: number;
  freeMonthlyReveals: number;
  memberMonthlyReveals: number;
  isBillingEnabled: boolean;
  isOwnerBillingEnabled: boolean;
  ownerPricePaise: number;
}): Promise<AdminPremium> {
  const response = await apiFetch('/v1/admin/premium', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not save membership settings.');

  const parsed = zAdminPremium.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function fetchAdminOrdering(): Promise<AdminOrdering> {
  const response = await apiFetch('/v1/admin/ordering', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load the ordering setting.');

  const parsed = zAdminOrdering.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function saveAdminOrdering(input: SetOrderingRequest): Promise<AdminOrdering> {
  const response = await apiFetch('/v1/admin/ordering', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not save the ordering setting.');

  const parsed = zAdminOrdering.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function fetchAdminLedger(): Promise<AdminLedger> {
  const response = await apiFetch('/v1/admin/ledger', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load the ledger.');

  const parsed = zAdminLedger.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/**
 * Asks the server to give money back through Cashfree. The server checks the
 * amount against what is left to refund; this only carries the request.
 */
export async function refundOrder(orderCode: string, input: RefundRequest): Promise<Refund> {
  const response = await apiFetch(`/v1/admin/orders/${encodeURIComponent(orderCode)}/refunds`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not refund this order.');

  const parsed = zRefund.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Payments Cashfree took that no order could take, still to refund. */
export async function fetchUnappliedPayments(): Promise<UnappliedPayment[]> {
  const response = await apiFetch('/v1/admin/unapplied-payments', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load payments to refund.');

  const parsed = zUnappliedPaymentList.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data.items;
}

export interface MembershipFilters {
  gateway?: string;
  plan?: string;
  q?: string;
  status?: string;
}

export async function fetchAdminMemberships(filters: MembershipFilters): Promise<AdminMembershipList> {
  const response = await staffList('/v1/admin/memberships', filters);
  if (!response.ok) throw await problemFrom(response, 'Could not load memberships.');

  const parsed = zAdminMembershipList.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

async function actOnUnappliedPayment(path: string, fallback: string, body?: unknown): Promise<UnappliedPayment> {
  const response = await apiFetch(`/v1/admin/unapplied-payments/${path}`, {
    method: 'POST',
    credentials: 'include',
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (!response.ok) throw await problemFrom(response, fallback);

  const parsed = zUnappliedPayment.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** The whole amount back, through the Cashfree order it was paid on. */
export function refundUnappliedPayment(id: string): Promise<UnappliedPayment> {
  return actOnUnappliedPayment(`${encodeURIComponent(id)}/refund`, 'Could not refund this payment.');
}

/** Closes one handled another way; the note says how. */
export function resolveUnappliedPayment(id: string, note: string): Promise<UnappliedPayment> {
  return actOnUnappliedPayment(`${encodeURIComponent(id)}/resolve`, 'Could not resolve this payment.', { note });
}

/** Filters a listing search can carry; blank ones are left off the request. */
export type AdminListingFilters = {
  q?: string;
  status?: string;
  city?: string;
  offset?: number;
  limit?: number;
};

export async function fetchAdminListings(filters: AdminListingFilters): Promise<AdminListingPage> {
  const response = await staffList('/v1/admin/listings', filters);
  if (!response.ok) throw await problemFrom(response, 'Could not load listings.');

  const parsed = zAdminListingPage.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Paid orders not yet delivered, or (`returns`) refunded while a driver had them. */
export async function fetchAdminDeliveries(query: {
  view: 'open' | 'returns';
  offset: number;
}): Promise<AdminDeliveryPage> {
  const params = new URLSearchParams();
  if (query.view === 'returns') params.set('view', 'returns');
  if (query.offset > 0) params.set('offset', String(query.offset));
  const search = params.toString();

  const response = await apiFetch(`/v1/admin/deliveries${search ? `?${search}` : ''}`, {
    credentials: 'include',
  });
  if (!response.ok) throw await problemFrom(response, 'Could not load deliveries.');

  const parsed = zAdminDeliveryPage.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Collected from the seller, by the signed-in admin (the delivery route admits admins). */
export async function markCollected(orderCode: string): Promise<void> {
  const response = await apiFetch(`/v1/delivery/orders/${encodeURIComponent(orderCode)}/dispatch`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!response.ok) throw await problemFrom(response, 'Could not mark this order collected.');
  if (!zDispatchOrderResponse.safeParse(await response.json()).success) {
    throw new Error('The server returned an unexpected response.');
  }
}

/** Handed over, proven by the code the customer reads off their order. */
export async function markDelivered(orderCode: string, deliveryCode: string): Promise<void> {
  const response = await apiFetch(`/v1/delivery/orders/${encodeURIComponent(orderCode)}/deliver`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deliveryCode }),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not mark this order delivered.');
  if (!zDeliverOrderResponse.safeParse(await response.json()).success) {
    throw new Error('The server returned an unexpected response.');
  }
}

export async function fetchAdminUsers(filters: {
  q?: string;
  role?: string;
  status?: string;
} = {}): Promise<AdminUser[]> {
  const response = await staffList('/v1/admin/users', filters);
  if (!response.ok) throw await problemFrom(response, 'Could not load accounts.');

  const json: unknown = await response.json();
  if (!Array.isArray(json)) throw new Error('The server returned an unexpected response.');

  return json.map((row) => {
    const parsed = zAdminUser.safeParse(row);
    if (!parsed.success) throw new Error('The server returned an unexpected response.');
    return parsed.data;
  });
}

/** `reason` is required to disable, and kept in the audit log. */
export async function setUserDisabled(
  userId: string,
  isDisabled: boolean,
  reason?: string,
): Promise<void> {
  const response = await apiFetch(`/v1/admin/users/${userId}/disabled`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ isDisabled, reason }),
  });

  if (!response.ok) throw await problemFrom(response, 'Could not change this account.');
}

export async function setUserVerifier(userId: string, verifier: boolean): Promise<void> {
  const response = await apiFetch(`/v1/admin/users/${userId}/role`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ verifier }),
  });

  if (!response.ok) throw await problemFrom(response, 'Could not change this account.');
}

export async function fetchSellerApplications(): Promise<SellerApplicationReview[]> {
  const response = await apiFetch('/v1/admin/seller-applications', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load seller applications.');

  const json: unknown = await response.json();
  if (!Array.isArray(json)) throw new Error('The server returned an unexpected response.');

  return json.map((row) => {
    const parsed = zSellerApplicationReview.safeParse(row);
    if (!parsed.success) throw new Error('The server returned an unexpected response.');
    return parsed.data;
  });
}

export async function reviewSellerApplication(
  id: string,
  decision: 'approved' | 'rejected' | 'more_info_required',
  feedback: string,
): Promise<void> {
  const response = await apiFetch(`/v1/admin/seller-applications/${id}/review`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision, feedback }),
  });

  if (!response.ok) throw await problemFrom(response, 'Could not record that decision.');
}

export async function fetchAgentApplications(): Promise<AgentApplicationReview[]> {
  const response = await apiFetch('/v1/agent-applications/admin', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load agent applications.');

  const parsed = zAgentApplicationReview.array().safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function fetchApprovedAgents(): Promise<ApprovedAgent[]> {
  const response = await apiFetch('/v1/agent-applications/admin/approved', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load approved agents.');

  const parsed = zApprovedAgent.array().safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Grants or revokes the "Checked by Buy N Build" badge for an agent, with a reason. */
export async function setAgentDesignation(id: string, grant: boolean, reason: string): Promise<ApprovedAgent> {
  const response = await apiFetch(`/v1/agent-applications/admin/${encodeURIComponent(id)}/designation`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant, reason }),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not change the designation.');

  const parsed = zApprovedAgent.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/**
 * Marks an agent's RERA number as found on the state register, or takes that
 * back. Sends the number and state the reviewer was shown, so a registration
 * the agent changed meanwhile is refused rather than verified unseen.
 */
export async function verifyAgentRera(
  id: string,
  isVerified: boolean,
  reraNumber: string,
  reraState: string | null,
): Promise<AgentRera> {
  const response = await apiFetch(`/v1/agent-applications/admin/${encodeURIComponent(id)}/rera-verified`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ isVerified, reraNumber, reraState: reraState ?? undefined }),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not change the RERA check.');

  const parsed = zAgentRera.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Approval creates the paid referral agent, with its code, on the server. */
export async function reviewAgentApplication(
  id: string,
  decision: 'approved' | 'rejected' | 'more_info_required',
  feedback: string,
): Promise<void> {
  const response = await apiFetch(`/v1/agent-applications/admin/${encodeURIComponent(id)}/review`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision, feedback }),
  });

  if (!response.ok) throw await problemFrom(response, 'Could not record that decision.');
}

/** Metadata only; the file opens from the admin-only endpoint in a new tab. */
export async function fetchAgentApplicationDocuments(
  applicationId: string,
): Promise<ApplicationDocument[]> {
  const response = await apiFetch(
    `/v1/agent-applications/admin/${encodeURIComponent(applicationId)}/documents`,
    { credentials: 'include' },
  );
  if (!response.ok) throw await problemFrom(response, 'Could not load the documents.');

  const parsed = zApplicationDocument.array().safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function fetchSupportTickets(): Promise<SupportTicket[]> {
  const response = await apiFetch('/v1/admin/support-tickets', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load support tickets.');

  const json: unknown = await response.json();
  if (!Array.isArray(json)) throw new Error('The server returned an unexpected response.');

  return json.map((row) => {
    const parsed = zSupportTicket.safeParse(row);
    if (!parsed.success) throw new Error('The server returned an unexpected response.');
    return parsed.data;
  });
}

export async function respondToTicket(
  id: string,
  status: 'answered' | 'closed',
  note: string,
): Promise<void> {
  const response = await apiFetch(`/v1/admin/support-tickets/${id}/respond`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, note }),
  });

  if (!response.ok) throw await problemFrom(response, 'Could not record that response.');
}

export async function fetchSellers(): Promise<AdminSeller[]> {
  const response = await apiFetch('/v1/admin/sellers', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load sellers.');

  const parsed = zAdminSeller.array().safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/**
 * What the platform keeps from one seller.
 *
 * Nothing this seller lists can be bought until it is set — the order service
 * refuses rather than defaulting to a rate nobody agreed to.
 */
export async function setSellerCommission(
  sellerId: string,
  commissionBp: number,
): Promise<AdminSeller> {
  const response = await apiFetch(`/v1/admin/sellers/${sellerId}/commission`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ commissionBp }),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not save the commission rate.');

  const parsed = zAdminSeller.partial().safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data as AdminSeller;
}

export async function fetchAdminCategories(): Promise<Category[]> {
  const response = await apiFetch('/v1/admin/categories', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load categories.');

  const parsed = zCategory.array().safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export interface SubcategorySuggestionPage {
  items: SubcategorySuggestion[];
  total: number;
  page: number;
  limit: number;
}

/** Products the sub-category script placed, waiting for the team, a page at a time. */
export async function fetchSubcategorySuggestions(query: {
  category?: string;
  page?: number;
  limit?: number;
} = {}): Promise<SubcategorySuggestionPage> {
  const params = new URLSearchParams();
  if (query.category) params.set('category', query.category);
  if (query.page) params.set('page', String(query.page));
  if (query.limit) params.set('limit', String(query.limit));
  const suffix = params.toString() === '' ? '' : `?${params}`;
  const response = await apiFetch(`/v1/admin/subcategory-suggestions${suffix}`, { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load the suggestions.');

  const json = (await response.json()) as Partial<SubcategorySuggestionPage>;
  const items = zSubcategorySuggestion.array().safeParse(json.items);
  if (!items.success || typeof json.total !== 'number') throw new Error('The server returned an unexpected response.');
  return { items: items.data, total: json.total, page: json.page ?? 1, limit: json.limit ?? 100 };
}

/** Approve or dismiss up to 200 at once; returns how many were still waiting. */
export async function decideSubcategorySuggestions(ids: string[], decision: 'approve' | 'dismiss'): Promise<number> {
  const response = await apiFetch('/v1/admin/subcategory-suggestions/decide', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids, decision }),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not save the decision.');
  const json = (await response.json()) as { decided?: unknown };
  return typeof json.decided === 'number' ? json.decided : 0;
}

/** Every sub-category, retired included, with how many products each has. */
export async function fetchAdminSubcategories(): Promise<AdminSubcategory[]> {
  const response = await apiFetch('/v1/admin/subcategories', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load sub-categories.');

  const parsed = zAdminSubcategory.array().safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** A sub-category inside a category, or with `parentSlug` a type inside one; an existing slug is renamed, reordered or retired. */
export async function saveSubcategory(input: {
  slug: string;
  categorySlug: string;
  parentSlug?: string;
  name: string;
  sortOrder?: number;
  isActive?: boolean;
}): Promise<AdminSubcategory> {
  const response = await apiFetch('/v1/admin/subcategories', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not save the sub-category.');

  const parsed = zAdminSubcategory.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Sending a slug that already exists renames or reorders it rather than failing. */
export async function saveCategory(input: {
  slug: string;
  name: string;
  sortOrder?: number;
  isActive?: boolean;
}): Promise<Category> {
  const response = await apiFetch('/v1/admin/categories', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not save the category.');

  const parsed = zCategory.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export interface ProductQuery {
  q?: string;
  category?: string;
  status?: 'all' | 'active' | 'retired';
  needs?: 'brand' | 'gst';
  page?: number;
  limit?: number;
}

/**
 * One page of products, filtered on the server.
 *
 * This used to ask for every product and hand the lot to the screen. That was
 * fine for twelve; one research import made it six hundred, and a browser
 * cannot filter what it cannot hold.
 */
export async function fetchAdminProducts(query: ProductQuery = {}): Promise<AdminProductPage> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '' && value !== 'all') params.set(key, String(value));
  }
  const suffix = params.toString() === '' ? '' : `?${params}`;

  const response = await apiFetch(`/v1/admin/products${suffix}`, { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load products.');

  const parsed = zAdminProductPage.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** One GST rate across a category, or across the products a person ticked. */
export async function setGstForProducts(body: SetGstRequest): Promise<number> {
  const response = await apiFetch('/v1/admin/products/gst', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not change the GST rate.');

  const json: unknown = await response.json();
  const updated = (json as { updated?: unknown }).updated;
  return typeof updated === 'number' ? updated : 0;
}

/** Omit `id` to create a product; send it to change one. */
/** Products with options, each with its options. */
export async function fetchProductGroups(q = ''): Promise<AdminProductGroup[]> {
  const suffix = q.trim() === '' ? '' : `?${new URLSearchParams({ q: q.trim() })}`;
  const response = await apiFetch(`/v1/admin/product-groups${suffix}`, { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load products with options.');

  const parsed = zAdminProductGroup.array().safeParse(((await response.json()) as { items?: unknown }).items);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Products with options the catalogue script suggests, waiting for the team. */
export async function fetchProductGroupSuggestions(): Promise<ProductGroupSuggestion[]> {
  const response = await apiFetch('/v1/admin/product-group-suggestions', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load the suggestions.');

  const parsed = zProductGroupSuggestion.array().safeParse(((await response.json()) as { items?: unknown }).items);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Not suggested again, however often the script runs. */
export async function dismissProductGroupSuggestion(id: string): Promise<void> {
  const response = await apiFetch(`/v1/admin/product-group-suggestions/${encodeURIComponent(id)}/dismiss`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!response.ok) throw await problemFrom(response, 'Could not dismiss the suggestion.');
}

export async function saveProductGroup(input: SaveProductGroupRequest): Promise<AdminProductGroup> {
  const response = await apiFetch('/v1/admin/product-groups', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not save the product with options.');

  const parsed = zAdminProductGroup.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function saveProduct(input: SaveProductRequest): Promise<AdminProduct> {
  const response = await apiFetch('/v1/admin/products', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not save the product.');

  const parsed = zAdminProduct.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}


/**
 * How long a seller's money is held after delivery.
 *
 * A setting rather than a constant because the client had not decided between
 * two days and three, and hold-and-release could not wait for him.
 */
export async function fetchPayoutSettings(): Promise<PayoutSettings> {
  const response = await apiFetch('/v1/admin/payouts/settings', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load the payout settings.');

  const parsed = zPayoutSettings.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function savePayoutHoldDays(holdDays: number): Promise<PayoutSettings> {
  const response = await apiFetch('/v1/admin/payouts/settings', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ holdDays }),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not change the hold period.');

  const parsed = zPayoutSettings.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** What every seller is owed, split by whether it can be paid yet. */
export async function fetchSellerBalances(): Promise<SellerBalance[]> {
  const response = await apiFetch('/v1/admin/payouts/balances', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load seller balances.');

  const parsed = zSellerBalance.array().safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/**
 * One page of the orders somebody works from when settling up by hand, oldest
 * release first. With a seller, also what that seller owes back.
 */
export async function fetchPayoutsDue(
  query: { sellerId?: string; page?: number } = {},
): Promise<PayoutDuePage> {
  const params = new URLSearchParams();
  if (query.sellerId) params.set('sellerId', query.sellerId);
  if (query.page && query.page > 1) params.set('page', String(query.page));
  const search = params.toString();

  const response = await apiFetch(`/v1/admin/payouts/due${search ? `?${search}` : ''}`, {
    credentials: 'include',
  });
  if (!response.ok) throw await problemFrom(response, 'Could not load what is due.');

  const parsed = zPayoutDuePage.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Records a bank transfer to a seller against the orders it paid for. */
export async function recordPayout(input: PayoutRequest): Promise<PayoutBatch> {
  const response = await apiFetch('/v1/admin/payouts', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not record this payout.');

  const parsed = zPayoutBatch.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}


/** Every brand, with how many products carry it. */
export async function fetchAdminBrands(): Promise<AdminBrand[]> {
  const response = await apiFetch('/v1/admin/brands', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load brands.');

  const parsed = zAdminBrand.array().safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function saveBrand(body: SaveBrandRequest): Promise<AdminBrand> {
  const response = await apiFetch('/v1/admin/brands', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not save the brand.');

  const parsed = zAdminBrand.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Folds one brand into another. The duplicate goes; its products move. */
export async function mergeBrands(body: MergeBrandsRequest): Promise<{ moved: number; into: string }> {
  const response = await apiFetch('/v1/admin/brands/merge', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not merge those brands.');

  const json: unknown = await response.json();
  const shape = json as { moved?: unknown; into?: unknown };
  return {
    moved: typeof shape.moved === 'number' ? shape.moved : 0,
    into: typeof shape.into === 'string' ? shape.into : '',
  };
}

/**
 * The scans on one seller application.
 *
 * Metadata only. The bytes come from
 * `/v1/admin/seller-applications/documents/:id/file`, which the browser fetches
 * directly when a reviewer follows the link — there is no reason for an Aadhaar
 * card to pass through JavaScript on its way to being looked at.
 */
export async function fetchApplicationDocuments(
  applicationId: string,
): Promise<ApplicationDocument[]> {
  const response = await apiFetch(
    `/v1/admin/seller-applications/${encodeURIComponent(applicationId)}/documents`,
    { credentials: 'include' },
  );
  if (!response.ok) throw await problemFrom(response, 'Could not load the documents.');

  const parsed = zApplicationDocument.array().safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

type RevenueSheetQuery = NonNullable<GetRevenueSheetData['query']>;

export async function fetchRevenueSheet(
  query: RevenueSheetQuery & Required<Pick<RevenueSheetQuery, 'granularity' | 'fiscalMode'>>,
): Promise<RevenueSheetResponse> {
  const params = new URLSearchParams();
  params.set('granularity', query.granularity);
  params.set('fiscalMode', query.fiscalMode);
  if (query.from) params.set('from', query.from);
  if (query.to) params.set('to', query.to);

  const response = await apiFetch(`/v1/admin/revenue-sheets?${params}`, { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load revenue sheets.');

  const parsed = zRevenueSheetResponse.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export function revenueSheetCsvUrl(
  query: Required<NonNullable<ExportRevenueSheetCsvData['query']>>,
): string {
  const params = new URLSearchParams({
    kind: query.kind,
    granularity: query.granularity,
    fiscalMode: query.fiscalMode,
    from: query.from,
    to: query.to,
  });
  return `/v1/admin/revenue-sheets/export.csv?${params}`;
}

/** Fetched rather than linked, so a refused export is a message and not a saved error page. */
export async function downloadRevenueSheetCsv(
  query: Parameters<typeof revenueSheetCsvUrl>[0],
): Promise<void> {
  const response = await apiFetch(revenueSheetCsvUrl(query), { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not export this sheet.');

  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download =
    query.kind === 'orders'
      ? `buynbuild-order-gst-register-${query.from}-to-${query.to}.csv`
      : `buynbuild-revenue-${query.granularity}-${query.from}-to-${query.to}.csv`;
  link.click();
  // After the click has been handled: revoking at once cancels the download in Safari.
  setTimeout(() => URL.revokeObjectURL(url));
}

export async function fetchPayoutHistory(
  query: NonNullable<ListPayoutHistoryData['query']> = {},
): Promise<PayoutHistoryPage> {
  const params = new URLSearchParams();
  if (query.sellerId) params.set('sellerId', query.sellerId);
  if (query.page && query.page > 1) params.set('page', String(query.page));
  if (query.limit) params.set('limit', String(query.limit));
  const qs = params.toString();

  const response = await apiFetch(`/v1/admin/payouts/history${qs ? `?${qs}` : ''}`, {
    credentials: 'include',
  });
  if (!response.ok) throw await problemFrom(response, 'Could not load payout history.');

  const parsed = zPayoutHistoryPage.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function setUserStaffRoles(
  userId: string,
  staffRoles: StaffRole[],
): Promise<StaffRolesResult> {
  const response = await apiFetch(`/v1/admin/users/${encodeURIComponent(userId)}/staff-roles`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ staffRoles }),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not update staff roles.');
  const parsed = zStaffRolesResult.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function setUserBlocked(
  userId: string,
  input: SetUserBlockedRequest,
): Promise<UserBlockResult> {
  const response = await apiFetch(`/v1/admin/users/${encodeURIComponent(userId)}/blocked`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not update account block status.');
  const parsed = zUserBlockResult.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function setUserDriver(
  userId: string,
  driver: boolean,
): Promise<UserDriverResult> {
  const response = await apiFetch(`/v1/admin/users/${encodeURIComponent(userId)}/driver`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ driver }),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not update driver role.');
  const parsed = zUserDriverResult.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function setSellerStatus(
  sellerId: string,
  input: SetSellerStatusRequest,
): Promise<SellerStatusResult> {
  const response = await apiFetch(`/v1/admin/sellers/${encodeURIComponent(sellerId)}/status`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not update seller status.');
  const parsed = zSellerStatusResult.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}
