/**
 * The builders list and a builder's page: its filters as route parameters
 * (project rule: a search lives in the URL), what they ask the server, how
 * pages join, and the words.
 */
import type { BuilderDirectoryEntry } from '@buybuild/contracts/types';
import { mergePages } from '../../lib/pages.ts';

export const BUILDER_PAGE_SIZE = 24;
/** The server cuts a longer search off. */
export const MAX_BUILDER_SEARCH = 100;

export interface BuilderFilters {
  q: string;
  /** '' is any city. */
  city: string;
  isVerifiedOnly: boolean;
}

/** Anything unknown is dropped: an address is user-editable. */
export function builderFilters(
  params: Record<string, string | string[] | undefined>,
): BuilderFilters {
  const one = (key: string) => {
    const value = params[key];
    return ((Array.isArray(value) ? value[0] : value) ?? '').trim().slice(0, MAX_BUILDER_SEARCH);
  };
  return { q: one('q'), city: one('city'), isVerifiedOnly: one('verified') === 'true' };
}

export function builderQuery(filters: BuilderFilters, offset: number): string {
  const pairs: [string, string][] = [
    ['q', filters.q],
    ['city', filters.city],
    ['verified', filters.isVerifiedOnly ? 'true' : ''],
  ];
  return [
    `limit=${BUILDER_PAGE_SIZE}`,
    `offset=${offset}`,
    ...pairs
      .filter(([, value]) => value !== '')
      .map(([key, value]) => `${key}=${encodeURIComponent(value)}`),
  ].join('&');
}

/** `mergePages` for builders, whose code is the slug. */
export function mergeBuilderPages(
  pages: readonly {
    items: readonly BuilderDirectoryEntry[];
    total: number;
    received?: number;
  }[],
) {
  const merged = mergePages(
    pages.map((page) => ({
      ...page,
      items: page.items.map((builder) => ({ listingCode: builder.slug, builder })),
    })),
  );
  return { ...merged, items: merged.items.map((item) => item.builder) };
}

/** "3 live projects, since 1998" */
export function liveLine(count: number, since: number | null | undefined): string {
  const live = `${count} live ${count === 1 ? 'project' : 'projects'}`;
  return since ? `${live}, since ${since}` : live;
}

/** The first letters of its first two words, for a builder with no logo. */
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
}

/** A builder's page: the app's route is the website's path, so their links are the same. */
export function builderPath(slug: string): `/properties/builders/${string}` {
  return `/properties/builders/${encodeURIComponent(slug)}`;
}

/** The builder typed it, so only a web address is opened, as the website does. */
export function webAddress(url: string | null | undefined): string | null {
  return url && /^https?:\/\//i.test(url) ? url : null;
}
