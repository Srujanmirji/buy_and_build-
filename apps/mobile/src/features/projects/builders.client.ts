import { zBuilderDirectoryResult, zBuilderPage } from '@buybuild/contracts/schemas';
import type { BuilderDirectoryResult, BuilderPage } from '@buybuild/contracts/types';
import { apiRequest, parsedList, parsedWith } from '@/lib/api';
import { builderQuery, type BuilderFilters } from './builderSearch';

/** Builders with a live project. No contact fields come back. */
export function searchBuilders(
  filters: BuilderFilters,
  offset: number,
  signal?: AbortSignal,
): Promise<BuilderDirectoryResult & { received: number }> {
  return apiRequest(
    `/v1/projects/builders?${builderQuery(filters, offset)}`,
    parsedList(zBuilderDirectoryResult),
    { anonymous: true, signal, fallbackError: 'Could not load builders.' },
  );
}

/** A builder and their live projects. No phone number is in it. */
export function getBuilder(slug: string): Promise<BuilderPage> {
  return apiRequest(`/v1/projects/builders/${encodeURIComponent(slug)}`, parsedWith(zBuilderPage), {
    anonymous: true,
    fallbackError: 'Could not load this builder.',
  });
}
