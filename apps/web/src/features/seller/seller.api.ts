import { problemFrom } from '../../shared/api/problem';
import {
  zApplicationDocument,
  zCatalogueFacet,
  zSellerEnquiry,
  zSellerEnquiryPage,
  zSellerOrderPage,
  zSellerStatement,
  zSellerProductPage,
  zSellerApplicationStatus,
  zSellerWorkspace,
} from '@buybuild/contracts/schemas';
import type {
  ApplicationDocument,
  CatalogueFacet,
  ListedOffer,
  SellerEnquiry,
  SellerEnquiryPage,
  SellerOrder,
  SellerOrderPage,
  SellerStatement,
  SellerProductPage,
  SaveOfferRequest,
  SellerApplicationStatus,
  SellerWorkspace,
} from '@buybuild/contracts/types';
import type { DocumentApi } from '../../shared/components/DocumentUpload';
import { toOffers } from './listed-products';
import type { SellerApplication } from './types';
import { apiFetch } from '../../shared/api/api-origin';

/**
 * What actually leaves the browser.
 *
 * `account` goes no further than this: the name and phone on it are read
 * from the session, so they are already on the account doing the submitting.
 */
function withoutCredentials(application: SellerApplication) {
  const copy: Partial<SellerApplication> = { ...application };
  delete copy.account;
  delete copy.listing;

  // The listing goes as the API takes it: product ids and prices in paise.
  // Names and brands were only ever for showing the applicant their choices.
  const listing = application.listing
    ? {
        pincodes: application.listing.pincodes,
        offers: toOffers(application.listing.products),
      }
    : undefined;

  return listing ? { ...copy, listing } : copy;
}

export async function submitSellerApplication(
  application: SellerApplication,
): Promise<SellerApplicationStatus> {
  const response = await apiFetch('/v1/seller/applications', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    // The server takes what it needs and drops the rest — uploaded documents
    // included, since there is nowhere to store a file.
    body: JSON.stringify(withoutCredentials(application)),
  });

  if (!response.ok) throw await problemFrom(response, 'Could not submit your application.');

  const parsed = zSellerApplicationStatus.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Null only when the server says this account has never applied; anything else it cannot tell throws. */
export async function fetchMySellerApplication(): Promise<SellerApplicationStatus | null> {
  const response = await apiFetch('/v1/seller/applications/mine', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not check your application.');

  const parsed = zSellerApplicationStatus.nullable().safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/**
 * The seller behind this account: what he sells, and where he delivers.
 *
 * Refuses with 403 when the account has no approved application, which is the
 * ordinary case for most visitors rather than an error worth shouting about.
 */
export async function fetchSellerWorkspace(): Promise<SellerWorkspace> {
  const response = await apiFetch('/v1/seller/me', { credentials: 'include' });

  if (!response.ok) {
    throw await problemFrom(response, 'Could not load your seller account.');
  }

  const parsed = zSellerWorkspace.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export interface SellerProductQuery {
  q?: string;
  category?: string;
  /** A sub-category, or a type inside one. */
  subcategory?: string;
  mine?: boolean;
  /** Only his own products with no price yet, or out of stock. */
  needs?: 'price' | 'stock';
  page?: number;
  limit?: number;
}

/**
 * One page of products this seller may price.
 *
 * This used to ask for the whole catalogue and hand the lot to the screen.
 * Fine for twelve; one research import made it six hundred, and a seller
 * scrolling for his three is a seller who lists nothing.
 */
/**
 * The catalogue for somebody applying to sell, before they are a seller:
 * the same list and shape as `fetchSellableProducts`, with nothing their own.
 */
export async function fetchApplicantProducts(
  query: SellerProductQuery = {},
  signal?: AbortSignal,
): Promise<SellerProductPage> {
  return fetchProductPage('/v1/seller/applications/products', query, signal);
}

export async function fetchSellableProducts(
  query: SellerProductQuery = {},
  signal?: AbortSignal,
): Promise<SellerProductPage> {
  return fetchProductPage('/v1/seller/products', query, signal);
}

async function fetchProductPage(
  path: string,
  query: SellerProductQuery,
  signal?: AbortSignal,
): Promise<SellerProductPage> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '' && value !== false) params.set(key, String(value));
  }
  const suffix = params.toString() === '' ? '' : `?${params}`;

  const response = await apiFetch(`${path}${suffix}`, { credentials: 'include', signal });

  if (!response.ok) throw await problemFrom(response, 'Could not load the product list.');

  const parsed = zSellerProductPage.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** The categories to choose products from, each with its sub-categories and types. */
export async function fetchSellerShelves(): Promise<CatalogueFacet[]> {
  const response = await apiFetch('/v1/seller/shelves', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load the categories.');

  const parsed = zCatalogueFacet.array().safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Adds or changes many of this seller's products at once; one with no price waits in his shop. */
export async function saveSellerProducts(offers: ListedOffer[]): Promise<void> {
  const response = await apiFetch('/v1/seller/products', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ offers }),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not save your products.');
}

/** Takes products out of this seller's shop. */
export async function removeSellerProducts(skuIds: string[]): Promise<void> {
  const response = await apiFetch('/v1/seller/products/remove', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ skuIds }),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not remove that product.');
}

/**
 * Replaces the whole set of pincodes this seller delivers to.
 *
 * The whole set, not a difference: the seller is answering one question, and a
 * partial answer lets the two sides drift.
 */
export async function saveSellerPincodes(pincodes: string[]): Promise<string[]> {
  const response = await apiFetch('/v1/seller/pincodes', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pincodes }),
  });

  if (!response.ok) throw await problemFrom(response, 'Could not save your delivery areas.');

  const json = (await response.json()) as { pincodes?: unknown };
  return Array.isArray(json.pincodes) ? json.pincodes.map(String) : [];
}

/** This seller's price for one product. Sending it again updates it. */
export async function saveSellerOffer(offer: SaveOfferRequest): Promise<void> {
  const response = await apiFetch('/v1/seller/offers', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(offer),
  });

  if (!response.ok) throw await problemFrom(response, 'Could not save your price.');
}

/**
 * What this seller charges to deliver.
 *
 * Null keeps the platform's rates; zero means he delivers free. The two are
 * different answers, so both are sent explicitly rather than by omission.
 */
export async function saveSellerDelivery(terms: {
  deliveryFeePaise: number | null;
  freeAbovePaise: number | null;
}): Promise<void> {
  const response = await apiFetch('/v1/seller/delivery', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(terms),
  });

  if (!response.ok) throw await problemFrom(response, 'Could not save your delivery charge.');
}

/**
 * The scans on this account's own application.
 *
 * Metadata only. The files themselves are readable by a reviewer and nobody
 * else — an applicant already knows what they uploaded, and a second route
 * returning an Aadhaar card is a second route that has to be right.
 */
export async function fetchMyApplicationDocuments(): Promise<ApplicationDocument[]> {
  const response = await apiFetch('/v1/seller/applications/documents', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load your documents.');

  const parsed = zApplicationDocument.array().safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/**
 * Sends one file as the raw body.
 *
 * No FormData: the server takes one file per request with a type it has to
 * check anyway, so multipart would be ceremony on both ends. The browser sets
 * Content-Type from the File itself, which is the value the server validates.
 */
export async function uploadApplicationDocument(
  kind: string,
  file: File,
  signal?: AbortSignal,
): Promise<ApplicationDocument> {
  const response = await apiFetch(
    `/v1/seller/applications/documents/${encodeURIComponent(kind)}?name=${encodeURIComponent(file.name)}`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': file.type },
      body: file,
      signal,
    },
  );

  if (!response.ok) throw await problemFrom(response, 'Could not upload that document.');

  const parsed = zApplicationDocument.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function removeApplicationDocument(id: string): Promise<void> {
  const response = await apiFetch(`/v1/seller/applications/documents/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  });

  if (!response.ok) throw await problemFrom(response, 'Could not remove that document.');
}

/** The seller application's scans, for the shared DocumentUpload. */
export const SELLER_DOCUMENTS: DocumentApi = {
  list: fetchMyApplicationDocuments,
  upload: uploadApplicationDocument,
  remove: removeApplicationDocument,
};

/** Every scan the wizard asks for, on one step or another. */
export const WIZARD_DOCUMENT_KINDS = ['pan', 'address_proof', 'gst_certificate', 'business_proof', 'bank_proof'] as const;

export type SellerOrderStatus = SellerOrder['status'];

export interface SellerOrderQuery {
  status?: SellerOrderStatus;
  page?: number;
  limit?: number;
}

/**
 * One page of the orders placed with this seller, with a count per status.
 *
 * No buyer name, phone or address comes back: the platform delivers, so the
 * seller needs what to pack and when, not who it is for.
 */
export async function fetchSellerOrders(query: SellerOrderQuery = {}): Promise<SellerOrderPage> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value));
  }
  const suffix = params.toString() === '' ? '' : `?${params}`;

  const response = await apiFetch(`/v1/seller/orders${suffix}`, { credentials: 'include' });

  if (!response.ok) throw await problemFrom(response, 'Could not load your orders.');

  const parsed = zSellerOrderPage.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Whether anybody has ever ordered from this shop. */
export const hasSoldBefore = () => fetchSellerOrders({ limit: 1 }).then((page) => page.total > 0);

/**
 * The signed-in seller's balance and one page of their ledger. The server
 * takes the seller from the session; nothing here names one.
 */
export async function fetchSellerStatement(
  query: { page?: number; limit?: number } = {},
): Promise<SellerStatement> {
  const params = new URLSearchParams();
  if (query.page !== undefined && query.page > 1) params.set('page', String(query.page));
  if (query.limit !== undefined) params.set('limit', String(query.limit));
  const suffix = params.toString() === '' ? '' : `?${params}`;

  const response = await apiFetch(`/v1/seller/statement${suffix}`, { credentials: 'include' });

  if (!response.ok) throw await problemFrom(response, 'Could not load your earnings.');

  const parsed = zSellerStatement.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export type SellerEnquiryStatus = SellerEnquiry['status'];

export interface SellerEnquiryQuery {
  status?: SellerEnquiryStatus;
  page?: number;
  limit?: number;
}

/**
 * One page of the enquiries buyers sent this seller, newest first, with the
 * buyer's name and number — they asked to be called.
 */
export async function fetchSellerEnquiries(query: SellerEnquiryQuery = {}): Promise<SellerEnquiryPage> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value));
  }
  const suffix = params.toString() === '' ? '' : `?${params}`;

  const response = await apiFetch(`/v1/seller/enquiries${suffix}`, { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load your enquiries.');

  const parsed = zSellerEnquiryPage.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Marks one enquiry called, closed or new again. */
export async function setSellerEnquiryStatus(
  enquiryId: string,
  status: SellerEnquiryStatus,
): Promise<SellerEnquiry> {
  const response = await apiFetch(`/v1/seller/enquiries/${encodeURIComponent(enquiryId)}/status`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not update this enquiry.');

  const parsed = zSellerEnquiry.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}
