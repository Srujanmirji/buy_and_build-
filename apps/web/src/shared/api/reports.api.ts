import { problemError } from './problem';
import { zListingReportReceipt, zReportedPageSummary, zResolvePageReportsResult } from '@buybuild/contracts/schemas';
import type {
  ListingReportReceipt,
  ReportPageRequest,
  ReportedPageSummary,
  ResolvePageReportsResult,
  ResolveSubjectReportsRequest,
} from '@buybuild/contracts/types';

/** Reports on materials and service businesses. Projects and builders are in projects.api.ts. */
export type ReportedKind = 'material' | 'provider';

const BASE: Record<ReportedKind, string> = { material: '/v1/catalogue', provider: '/v1/providers' };

type Schema<T> = { safeParse: (value: unknown) => { success: boolean; data?: T } };

async function request<T>(path: string, init: RequestInit, schema: Schema<T>, fallback: string): Promise<T> {
  const response = await fetch(path, { credentials: 'include', ...init });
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

export function fetchReportedSubjects(kind: ReportedKind): Promise<ReportedPageSummary[]> {
  return request(
    `${BASE[kind]}/admin/reports`,
    {},
    zReportedPageSummary.array(),
    kind === 'material' ? 'Could not load reported materials.' : 'Could not load reported businesses.',
  );
}

export function resolveSubjectReports(
  kind: ReportedKind,
  body: ResolveSubjectReportsRequest,
): Promise<ResolvePageReportsResult> {
  return request(`${BASE[kind]}/admin/reports/resolve`, post(body), zResolvePageReportsResult, 'Could not resolve these reports.');
}
