import { problemError } from './problem';
import { zListingReportReceipt, zReportedPageSummary, zResolvePageReportsResult } from '@buybuild/contracts/schemas';
import type {
  ListingReportReceipt,
  ReportPageRequest,
  ReportedPageSummary,
  ResolvePageReportsResult,
  ResolveSubjectReportsRequest,
} from '@buybuild/contracts/types';
import { apiFetch } from './api-origin';

/**
 * Reports on materials, service businesses, buyer requirements, the responses to
 * them and leads. Projects and builders are in projects.api.ts.
 */
export type ReportedKind = 'material' | 'seller' | 'provider' | 'requirement' | 'response' | 'lead';

const BASE: Record<ReportedKind, string> = {
  material: '/v1/catalogue',
  seller: '/v1/catalogue/sellers',
  provider: '/v1/providers',
  requirement: '/v1/listings/requirements',
  response: '/v1/listings/requirement-responses',
  lead: '/v1/contact-reveals/received',
};

const LOAD_FAILED: Record<ReportedKind, string> = {
  material: 'Could not load reported materials.',
  seller: 'Could not load reported shops.',
  provider: 'Could not load reported businesses.',
  requirement: 'Could not load reported requirements.',
  response: 'Could not load reported responses.',
  lead: 'Could not load reported leads.',
};

type Schema<T> = { safeParse: (value: unknown) => { success: boolean; data?: T } };

async function request<T>(path: string, init: RequestInit, schema: Schema<T>, fallback: string): Promise<T> {
  const response = await apiFetch(path, { credentials: 'include', ...init });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) throw problemError(response, json, fallback);
  const parsed = schema.safeParse(json);
  if (!parsed.success || parsed.data === undefined) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

const post = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export function reportMaterial(skuCode: string, report: ReportPageRequest): Promise<ListingReportReceipt> {
  return request(
    `/v1/catalogue/skus/${encodeURIComponent(skuCode)}/reports`,
    post(report),
    zListingReportReceipt,
    'Could not send your report.',
  );
}

export function reportProvider(listingCode: string, report: ReportPageRequest): Promise<ListingReportReceipt> {
  return request(
    `/v1/providers/${encodeURIComponent(listingCode)}/reports`,
    post(report),
    zListingReportReceipt,
    'Could not send your report.',
  );
}

function sendReport(kind: 'requirement' | 'response' | 'lead', id: string, report: ReportPageRequest) {
  return request(
    `${BASE[kind]}/${encodeURIComponent(id)}/reports`,
    post(report),
    zListingReportReceipt,
    'Could not send your report.',
  );
}

export function reportRequirement(id: string, report: ReportPageRequest): Promise<ListingReportReceipt> {
  return sendReport('requirement', id, report);
}

export function reportResponse(id: string, report: ReportPageRequest): Promise<ListingReportReceipt> {
  return sendReport('response', id, report);
}

export function reportLead(id: string, report: ReportPageRequest): Promise<ListingReportReceipt> {
  return sendReport('lead', id, report);
}

export function fetchReportedSubjects(kind: ReportedKind): Promise<ReportedPageSummary[]> {
  return request(
    `${BASE[kind]}/admin/reports`,
    {},
    zReportedPageSummary.array(),
    LOAD_FAILED[kind],
  );
}

export function resolveSubjectReports(
  kind: ReportedKind,
  body: ResolveSubjectReportsRequest,
): Promise<ResolvePageReportsResult> {
  return request(`${BASE[kind]}/admin/reports/resolve`, post(body), zResolvePageReportsResult, 'Could not resolve these reports.');
}
