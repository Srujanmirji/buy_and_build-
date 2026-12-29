import { apiFetch } from './api-origin';
import { problemError } from './problem';
import {
  zBuilder,
  zBuilderDirectoryResult,
  zBuilderPage,
  zListingReportReceipt,
  zOwnProject,
  zProjectSearchResult,
  zPublicProject,
  zReportedPageSummary,
  zResolvePageReportsResult,
} from '@buybuild/contracts/schemas';
import type {
  Builder,
  BuilderDirectoryResult,
  BuilderInput,
  BuilderPage,
  ListingReportReceipt,
  ModerateProjectRequest,
  OwnProject,
  ProjectConfiguration,
  ProjectInput,
  ProjectSearchResult,
  PublicProject,
  ReportPageRequest,
  ReportedPageSummary,
  ResolvePageReportsRequest,
  ResolvePageReportsResult,
} from '@buybuild/contracts/types';

/**
 * New-build projects and their builders, read from and written to the server.
 * No response here carries a phone number: a project's builder is reached
 * through the reveal flow, as a listing's owner is.
 */
type Schema<T> = { safeParse: (value: unknown) => { success: boolean; data?: T } };

async function request<T>(path: string, init: RequestInit, schema: Schema<T>, fallback: string): Promise<T> {
  const response = await apiFetch(path, { credentials: 'include', ...init });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) throw problemError(response, json, fallback);
  const parsed = schema.safeParse(json);
  if (!parsed.success || parsed.data === undefined) {
    throw new Error('The server returned an unexpected response.');
  }
  return parsed.data;
}

/** Each element checked, without importing zod here (see listings.api.ts). */
function arrayOf<T>(item: Schema<T>): Schema<T[]> {
  return {
    safeParse(value: unknown) {
      if (!Array.isArray(value)) return { success: false };
      const rows: T[] = [];
      for (const entry of value) {
        const parsed = item.safeParse(entry);
        if (!parsed.success || parsed.data === undefined) return { success: false };
        rows.push(parsed.data);
      }
      return { success: true, data: rows };
    },
  };
}

const zNullableBuilder: Schema<Builder | null> = {
  safeParse: (value) => (value === null ? { success: true, data: null } : zBuilder.safeParse(value)),
};

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export interface ProjectFilters {
  city?: string;
  q?: string;
  construction?: string;
  bedrooms?: string;
  builder?: string;
  limit?: number;
  offset?: number;
}

export function searchProjects(
  filters: ProjectFilters,
  headers?: HeadersInit,
  signal?: AbortSignal,
): Promise<ProjectSearchResult> {
  const query = new URLSearchParams(
    Object.entries(filters)
      .filter(([, value]) => value !== undefined && value !== '')
      .map(([key, value]) => [key, String(value)]),
  );
  return request(`/v1/projects/search?${query}`, { headers, signal }, zProjectSearchResult, 'Could not load projects.');
}

export function fetchPublicProject(projectCode: string, headers?: HeadersInit): Promise<PublicProject> {
  return request(
    `/v1/projects/public/${encodeURIComponent(projectCode)}`,
    { headers },
    zPublicProject,
    'Could not load this project.',
  );
}

export interface BuilderDirectoryFilters {
  q?: string;
  city?: string;
  verified?: 'true';
  limit?: number;
  offset?: number;
}

export function listBuilders(
  filters: BuilderDirectoryFilters,
  headers?: HeadersInit,
): Promise<BuilderDirectoryResult> {
  const query = new URLSearchParams(
    Object.entries(filters)
      .filter(([, value]) => value !== undefined && value !== '')
      .map(([key, value]) => [key, String(value)]),
  );
  return request(`/v1/projects/builders?${query}`, { headers }, zBuilderDirectoryResult, 'Could not load builders.');
}

export function fetchBuilderPage(slug: string, headers?: HeadersInit): Promise<BuilderPage> {
  return request(
    `/v1/projects/builders/${encodeURIComponent(slug)}`,
    { headers },
    zBuilderPage,
    'Could not load this builder.',
  );
}

// --- a builder representative's own ---------------------------------------

export function fetchMyBuilder(): Promise<Builder | null> {
  return request('/v1/projects/my-builder', {}, zNullableBuilder, 'Could not load your builder profile.');
}

export function saveMyBuilder(input: BuilderInput): Promise<Builder> {
  return request('/v1/projects/my-builder', json('PUT', input), zBuilder, 'Could not save your builder profile.');
}

export function fetchMyProjects(): Promise<OwnProject[]> {
  return request('/v1/projects/mine', {}, arrayOf(zOwnProject), 'Could not load your projects.');
}

export function fetchMyProject(projectId: string): Promise<OwnProject> {
  return request(`/v1/projects/${encodeURIComponent(projectId)}`, {}, zOwnProject, 'Could not load this project.');
}

export function createProject(input: ProjectInput): Promise<OwnProject> {
  return request('/v1/projects', json('POST', input), zOwnProject, 'Could not create the project.');
}

export function updateProject(projectId: string, input: ProjectInput): Promise<OwnProject> {
  return request(
    `/v1/projects/${encodeURIComponent(projectId)}`,
    json('PATCH', input),
    zOwnProject,
    'Could not save the project.',
  );
}

export function setProjectConfigurations(
  projectId: string,
  configurations: ProjectConfiguration[],
): Promise<OwnProject> {
  return request(
    `/v1/projects/${encodeURIComponent(projectId)}/configurations`,
    json('PUT', { configurations }),
    zOwnProject,
    'Could not save the unit types.',
  );
}

export function submitProject(projectId: string): Promise<OwnProject> {
  return request(
    `/v1/projects/${encodeURIComponent(projectId)}/submit`,
    { method: 'POST' },
    zOwnProject,
    'Could not send the project for review.',
  );
}

export function uploadProjectMedia(
  projectId: string,
  kind: 'photo' | 'floor_plan',
  file: File,
  signal?: AbortSignal,
): Promise<OwnProject> {
  return request(
    `/v1/projects/${encodeURIComponent(projectId)}/media?kind=${kind}`,
    { method: 'POST', headers: { 'Content-Type': file.type }, body: file, signal },
    zOwnProject,
    'Could not upload the image.',
  );
}

export async function removeProjectMedia(projectId: string, mediaId: string): Promise<void> {
  const response = await apiFetch(
    `/v1/projects/${encodeURIComponent(projectId)}/media/${encodeURIComponent(mediaId)}`,
    { method: 'DELETE', credentials: 'include' },
  );
  if (!response.ok) throw problemError(response, await response.json().catch(() => null), 'Could not remove the image.');
}

// --- staff ------------------------------------------------------------------

export function fetchProjectReviewQueue(): Promise<OwnProject[]> {
  return request('/v1/projects/admin/queue', {}, arrayOf(zOwnProject), 'Could not load the project queue.');
}

export function moderateProject(projectId: string, body: ModerateProjectRequest): Promise<OwnProject> {
  return request(
    `/v1/projects/admin/${encodeURIComponent(projectId)}/moderate`,
    json('PATCH', body),
    zOwnProject,
    'Could not record the decision.',
  );
}

/** Sends the number and state the reviewer was shown, so a registration changed meanwhile is refused. */
export function verifyProjectRera(
  project: Pick<OwnProject, 'id' | 'reraNumber' | 'reraState'>,
  isVerified: boolean,
): Promise<OwnProject> {
  return request(
    `/v1/projects/admin/${encodeURIComponent(project.id)}/rera-verified`,
    json('POST', { isVerified, reraNumber: project.reraNumber ?? undefined, reraState: project.reraState }),
    zOwnProject,
    'Could not update RERA verification.',
  );
}

export function verifyBuilder(builderId: string, isVerified: boolean): Promise<Builder> {
  return request(
    `/v1/projects/admin/builders/${encodeURIComponent(builderId)}/verified`,
    json('POST', { isVerified }),
    zBuilder,
    'Could not update builder verification.',
  );
}

// --- reports ----------------------------------------------------------------

export function reportProject(projectCode: string, report: ReportPageRequest): Promise<ListingReportReceipt> {
  return request(
    `/v1/projects/public/${encodeURIComponent(projectCode)}/reports`,
    json('POST', report),
    zListingReportReceipt,
    'Could not send your report.',
  );
}

export function reportBuilder(slug: string, report: ReportPageRequest): Promise<ListingReportReceipt> {
  return request(
    `/v1/projects/builders/${encodeURIComponent(slug)}/reports`,
    json('POST', report),
    zListingReportReceipt,
    'Could not send your report.',
  );
}

export function fetchReportedPages(): Promise<ReportedPageSummary[]> {
  return request(
    '/v1/projects/admin/reports',
    {},
    arrayOf(zReportedPageSummary),
    'Could not load reported projects and builders.',
  );
}

export function resolvePageReports(body: ResolvePageReportsRequest): Promise<ResolvePageReportsResult> {
  return request(
    '/v1/projects/admin/reports/resolve',
    json('POST', body),
    zResolvePageReportsResult,
    'Could not resolve these reports.',
  );
}
