import type { PublicProvider } from '@buybuild/contracts/types';
import { findGroup, kindLabel } from './catalogue.ts';
import { findTrade } from './tradeList.ts';

type Trade = PublicProvider['category'];

/**
 * The twelve by their own names, the rest as the catalogue says them; a group's
 * address reads as the group. Only a slug neither knows reads as its words.
 */
export function tradeLabel(id: Trade): string {
  const words = id.replace(/[_-]+/g, ' ').trim();
  return (
    findTrade(id)?.one ??
    kindLabel(id) ??
    findGroup(id)?.name ??
    words.charAt(0).toUpperCase() + words.slice(1)
  );
}

/** "Contractors": the filter, a tile, and the service named in an interest, as the website words it. */
export function tradePlural(id: Trade): string {
  return findTrade(id)?.label ?? tradeLabel(id);
}

/**
 * The service named in "I'm interested": the trade code in words, which is what
 * the website sends, so the owner's counts add up. Not for the screen: it says
 * "Hvac" where `tradePlural` says "AC repair".
 */
export function interestService(id: Trade): string {
  const words = id.replace(/[_-]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The trade inside a sentence: "4 contractors", "1 AC technician", "No businesses". */
export function tradeNoun(trade: Trade | null, count: number): string {
  // Only the twelve have a plural to say: "4 locksmith" and "2 pest control" are not sentences.
  if (trade === null || !findTrade(trade)) return count === 1 ? 'business' : 'businesses';
  const label = tradeLabel(trade);
  const noun = /^[A-Z]{2}/.test(label) ? label : label.toLowerCase();
  return count === 1 ? noun : `${noun}s`;
}

/** "No plumbers listed in Hubballi yet", or "Locksmith: no businesses listed in Hubballi yet". */
export function noneListed({
  trade,
  district,
  q = '',
}: {
  trade: Trade | null;
  /** " in Dharwad district", or "" for everywhere. */
  district: string;
  q?: string;
}): string {
  const words = `${tradeNoun(trade, 0)}${q === '' ? '' : ` for “${q}”`} listed${district} yet`;
  return trade === null || findTrade(trade) ? `No ${words}` : `${tradeLabel(trade)}: no ${words}`;
}

/** What the directory is showing: "4 contractors in Hubballi", "12 businesses for “tiles”". */
export function directoryHeading({
  total,
  trade,
  city,
  q,
}: {
  total: number;
  trade: Trade | null;
  city: string | null;
  q: string;
}): string {
  return `${total} ${tradeNoun(trade, total)}${q === '' ? '' : ` for “${q}”`}${city === null ? '' : ` in ${city}`}`;
}

/** "Contractor, Navanagar": the trade and the nearest place it named. */
export function tradeAndPlace(provider: PublicProvider): string {
  return [tradeLabel(provider.category), provider.locality.trim() || provider.city]
    .filter(Boolean)
    .join(', ');
}

/**
 * What the provider says about their own track record — only what is there.
 *
 * Ratings are deliberately not here. Nothing in the API can write a review,
 * so every rating in the database today is seed data, and "5.0★ from 62
 * reviews" on a card would be presenting invented reviews as real ones. Add a
 * rating line when a customer can actually leave one.
 */
export function providerFacts(
  provider: Pick<PublicProvider, 'experienceYears' | 'projectsCompleted'>,
): string[] {
  const facts: string[] = [];
  const years = provider.experienceYears;
  const projects = provider.projectsCompleted;

  if (years > 0) facts.push(`${years} ${years === 1 ? 'year' : 'years'} in business`);
  if (projects > 0) facts.push(`${projects} ${projects === 1 ? 'project' : 'projects'}`);

  return facts;
}

/** What a row says to a screen reader. The trade is left out where the line under the name already begins with it. */
export function rowSpoken(
  provider: Pick<
    PublicProvider,
    'businessName' | 'category' | 'experienceYears' | 'projectsCompleted'
  >,
  detail: string,
): string {
  const trade = tradeLabel(provider.category);
  const isSaid = `${detail}, `.startsWith(`${trade}, `);
  return [provider.businessName, isSaid ? null : trade, detail, ...providerFacts(provider)]
    .filter(Boolean)
    .join(', ');
}

/** The locality the provider chose to show, and the city. */
export function providerPlace(provider: PublicProvider): string {
  return [provider.locality, provider.city].filter((part) => part.trim() !== '').join(', ');
}
