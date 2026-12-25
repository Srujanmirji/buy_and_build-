import { tradeLabel as catalogueLabel } from '@buybuild/contracts/trade-labels';
import type { PublicProvider } from '@buybuild/contracts/types';
import { interestService, tradeLabel, tradePlural } from './providerDisplay.ts';

/** The API's limit on the service named in an interest. */
const SERVICE_MAX = 80;

export interface WorkChoice {
  trade: string;
  /** What the business is told. The owner's counts group by these exact words. */
  sent: string;
  /** What the person reads: on the choice, and afterwards on "Interest sent". */
  label: string;
}

/**
 * The work a person can ask a business for: its trade, then the other services
 * it does. The words sent are the website's (`ReferenceServices`): the trade
 * from its slug, the others by their name in the catalogue.
 */
export function workChoices({
  category,
  alsoCategories = [],
}: Pick<PublicProvider, 'category' | 'alsoCategories'>): [WorkChoice, ...WorkChoice[]] {
  const others = [...new Set(alsoCategories)]
    .filter((trade) => trade !== category)
    .map((trade) => {
      const sent = (catalogueLabel(trade) ?? trade.replace(/_/g, ' ')).slice(0, SERVICE_MAX);
      // The catalogue's own words are sent as they are, mistakes and all, and never shown.
      return { trade, sent, label: tradeLabel(trade) };
    });
  return [
    { trade: category, sent: interestService(category), label: tradePlural(category) },
    ...others,
  ];
}
