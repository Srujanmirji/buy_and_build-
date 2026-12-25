import type { PortfolioItem } from '@buybuild/contracts/types';

/**
 * The words and order of a business's past work. Everything here was typed by
 * the business, so it is only ever shown as plain text.
 */

/** The server sends no order: photos first, so the page opens on one, then the newest. */
export function sortWork(jobs: readonly PortfolioItem[]): PortfolioItem[] {
  return [...jobs].sort(
    (a, b) =>
      Number(b.imageUrl !== '') - Number(a.imageUrl !== '') ||
      b.year - a.year ||
      a.title.localeCompare(b.title) ||
      a.id.localeCompare(b.id),
  );
}

const joined = (...parts: (string | number)[]) =>
  parts
    .map((part) => String(part).trim())
    .filter(Boolean)
    .join(', ');

/** "Hubballi, 2026": under a job's title on its photo. */
export const jobPlace = (job: PortfolioItem): string => joined(job.city, job.year);

/** "Building construction, Hubballi": what kind of work, and where. */
export const jobWords = (job: PortfolioItem): string => joined(job.category, job.city);

/** What a job's photo says to a screen reader. */
export const jobSaid = (job: PortfolioItem): string => joined(job.title, jobPlace(job));

export const jobCount = (count: number): string => `${count} ${count === 1 ? 'job' : 'jobs'}`;

/** "Photos of your work" on your own page: nothing until the count is known. */
export const jobsValue = (count: number | undefined): string | undefined =>
  count === undefined ? undefined : count === 0 ? 'Add' : jobCount(count);

/** Every job after the first, three to a row of the page's mosaic. */
export function mosaicRows<T>(jobs: readonly T[]): { item: T; index: number }[][] {
  const rest = jobs.slice(1).map((item, at) => ({ item, index: at + 1 }));
  return Array.from({ length: Math.ceil(rest.length / 3) }, (_, row) =>
    rest.slice(row * 3, row * 3 + 3),
  );
}
