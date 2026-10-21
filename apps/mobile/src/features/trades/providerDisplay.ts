import type { PublicProvider } from '@buybuild/contracts/types';

type Trade = PublicProvider['category'];

/**
 * The four trades, as the form that lists one and the screens that browse
 * them both call them. Moved out of `sell/service.tsx` when browsing needed
 * the same words — singular for a card ("Plumber"), plural for a filter.
 */
export const TRADES: readonly { id: Trade; label: string; plural: string }[] = [
  { id: 'architects', label: 'Architect', plural: 'Architects' },
  { id: 'plumbers', label: 'Plumber', plural: 'Plumbers' },
  { id: 'electricians', label: 'Electrician', plural: 'Electricians' },
  { id: 'contractors', label: 'Contractor', plural: 'Contractors' },
];

export function tradeLabel(id: Trade): string {
  return TRADES.find((trade) => trade.id === id)?.label ?? id;
}

/**
 * What the provider says about their own track record — only what is there.
 *
 * Ratings are deliberately not here. Nothing in the API can write a review,
 * so every rating in the database today is seed data, and "5.0★ from 62
 * reviews" on a card would be presenting invented reviews as real ones. Add a
 * rating line when a customer can actually leave one.
 */
export function providerFacts(provider: PublicProvider): string[] {
  const facts: string[] = [];
  const years = provider.experienceYears;
  const projects = provider.projectsCompleted;

  if (years > 0) facts.push(`${years} ${years === 1 ? 'year' : 'years'} in business`);
  if (projects > 0) facts.push(`${projects} ${projects === 1 ? 'project' : 'projects'}`);

  return facts;
}

/** The locality the provider chose to show, and the city. */
export function providerPlace(provider: PublicProvider): string {
  return [provider.locality, provider.city].filter((part) => part.trim() !== '').join(', ');
}
