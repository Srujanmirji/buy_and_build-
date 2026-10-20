/**
 * The budget ranges offered on the properties filter.
 *
 * Buying and renting need different bands. The filter used to offer only sale
 * ranges — "₹50 Lac – ₹1 Cr" — which is meaningless to somebody looking for a
 * flat to rent, and the control ignored the choice anyway: it was a `select`
 * with no `value` and no `onChange`, so picking a range filtered nothing.
 *
 * Money is integer paise here as everywhere. ₹50 lakh is 5_000_000_00.
 */
export interface BudgetBand {
  id: string;
  label: string;
  minPricePaise?: number;
  maxPricePaise?: number;
}

const LAKH = 100_000_00;
const CRORE = 100_00_000_00;

export const SALE_BUDGETS: BudgetBand[] = [
  { id: 'all', label: 'Budget: All' },
  { id: 'under-50l', label: 'Under ₹50 Lac', maxPricePaise: 50 * LAKH },
  { id: '50l-1cr', label: '₹50 Lac – ₹1 Cr', minPricePaise: 50 * LAKH, maxPricePaise: CRORE },
  { id: '1cr-2.5cr', label: '₹1 Cr – ₹2.5 Cr', minPricePaise: CRORE, maxPricePaise: 2.5 * CRORE },
  { id: '2.5cr-plus', label: '₹2.5 Cr & Above', minPricePaise: 2.5 * CRORE },
];

export const RENT_BUDGETS: BudgetBand[] = [
  { id: 'all', label: 'Budget: All' },
  { id: 'under-10k', label: 'Under ₹10,000/mo', maxPricePaise: 10_000_00 },
  { id: '10k-25k', label: '₹10,000 – ₹25,000/mo', minPricePaise: 10_000_00, maxPricePaise: 25_000_00 },
  { id: '25k-50k', label: '₹25,000 – ₹50,000/mo', minPricePaise: 25_000_00, maxPricePaise: 50_000_00 },
  { id: '50k-plus', label: '₹50,000 & Above', minPricePaise: 50_000_00 },
];

export function budgetsFor(isRenting: boolean): BudgetBand[] {
  return isRenting ? RENT_BUDGETS : SALE_BUDGETS;
}

export function findBand(bands: BudgetBand[], id: string): BudgetBand {
  return bands.find((band) => band.id === id) ?? bands[0];
}
