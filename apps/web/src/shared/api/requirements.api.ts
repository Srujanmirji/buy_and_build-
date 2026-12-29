import {
  zBuyerRequirementPage,
  zMyBuyerRequirement,
  zRequirementResponse,
  zRequirementResponseResult,
} from '@buybuild/contracts/schemas';
import type {
  BuyerRequirementPage,
  BuyerRequirementRequest,
  MyBuyerRequirement,
  RequirementResponse,
  RequirementResponseResult,
  RespondToRequirementRequest,
  UpdateBuyerRequirementRequest,
} from '@buybuild/contracts/types';
import { problemFrom } from './problem';
import { apiFetch } from './api-origin';

/**
 * Buyer requirements: what a buyer or tenant is looking for, and the
 * responses from agents, builders and owners.
 *
 * The buyer's phone number only ever arrives in `buyerPhone` on a browse item
 * or a respond result, to someone who responded. Nothing here puts it in a URL
 * or logs it.
 */
const BASE = '/v1/listings/requirements';
const UNREADABLE = 'The server returned an unexpected response.';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

export interface BrowseFilters {
  city?: string;
  intent?: 'buy' | 'rent';
  propertyType?: string;
  limit?: number;
  offset?: number;
}

export async function fetchMyRequirements(): Promise<MyBuyerRequirement[]> {
  const response = await apiFetch(`${BASE}/mine`, { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load your requirements.');
  const parsed = zMyBuyerRequirement.array().safeParse(await response.json());
  if (!parsed.success) throw new Error(UNREADABLE);
  return parsed.data;
}

export async function postRequirement(body: BuyerRequirementRequest): Promise<MyBuyerRequirement> {
  const response = await apiFetch(BASE, {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not post your requirement.');
  const parsed = zMyBuyerRequirement.safeParse(await response.json());
  if (!parsed.success) throw new Error(UNREADABLE);
  return parsed.data;
}

export async function updateRequirement(id: string, patch: UpdateBuyerRequirementRequest): Promise<MyBuyerRequirement> {
  const response = await apiFetch(`${BASE}/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(patch),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not save your changes.');
  const parsed = zMyBuyerRequirement.safeParse(await response.json());
  if (!parsed.success) throw new Error(UNREADABLE);
  return parsed.data;
}

/** Deletes it and every response to it, for good. */
export async function deleteRequirement(id: string): Promise<void> {
  const response = await apiFetch(`${BASE}/${encodeURIComponent(id)}`, { method: 'DELETE', credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not delete your requirement.');
}

export async function fetchRequirementResponses(id: string): Promise<RequirementResponse[]> {
  const response = await apiFetch(`${BASE}/${encodeURIComponent(id)}/responses`, { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load the responses.');
  const parsed = zRequirementResponse.array().safeParse(await response.json());
  if (!parsed.success) throw new Error(UNREADABLE);
  return parsed.data;
}

export async function browseRequirements(filters: BrowseFilters): Promise<BuyerRequirementPage> {
  const query = new URLSearchParams();
  if (filters.city) query.set('city', filters.city);
  if (filters.intent) query.set('intent', filters.intent);
  if (filters.propertyType) query.set('propertyType', filters.propertyType);
  if (filters.limit !== undefined) query.set('limit', String(filters.limit));
  if (filters.offset) query.set('offset', String(filters.offset));
  const suffix = query.size > 0 ? `?${query}` : '';
  const response = await apiFetch(`${BASE}${suffix}`, { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load requirements.');
  const parsed = zBuyerRequirementPage.safeParse(await response.json());
  if (!parsed.success) throw new Error(UNREADABLE);
  return parsed.data;
}

export async function respondToRequirement(
  id: string,
  body: RespondToRequirementRequest,
): Promise<RequirementResponseResult> {
  const response = await apiFetch(`${BASE}/${encodeURIComponent(id)}/responses`, {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not send your response.');
  const parsed = zRequirementResponseResult.safeParse(await response.json());
  if (!parsed.success) throw new Error(UNREADABLE);
  return parsed.data;
}
