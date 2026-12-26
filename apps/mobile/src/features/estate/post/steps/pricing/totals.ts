import { formatINR, formatPropertyPrice, parseRupeesToPaise } from '@buybuild/utils/formatters';
import { pricingChoices } from '@buybuild/utils/listing-form/post-inputs';
import { livingAsks } from '@buybuild/utils/listing-form/post-living';
import { givenAreaSqft, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';

/**
 * What the typed amounts come to, in whole paise. Each is null until every
 * amount it needs can be read, so a total is never shown short of something.
 */
export interface Sum {
  lines: { label: string; value: string }[];
  total: { label: string; value: string };
}

const MONTHS_IN_YEAR = 12;
/** An amount typed but unreadable, which stops a total; an empty one is only left out. */
const amountOf = (text: string): number | null | undefined => (text.trim() === '' ? undefined : parseRupeesToPaise(text));
const isMonthly = (draft: OwnerListingDraft) => draft.maintenancePeriod === '' || draft.maintenancePeriod === 'monthly';

/** The first rent, the deposit and the first upkeep of a home. A lease is one big amount, so it has no such sum. */
export function moveInSum(draft: OwnerListingDraft): Sum | null {
  const rent = parseRupeesToPaise(draft.price);
  const deposit = amountOf(draft.deposit);
  const upkeep = pricingChoices(draft).asksMaintenanceAmount ? amountOf(draft.maintenance) : undefined;
  if (draft.rentMode === 'lease' || rent === null || deposit === null || deposit === undefined || upkeep === null) return null;
  // Upkeep paid by the quarter or the year is not a month's amount, so the sum would mislead.
  if (upkeep && !isMonthly(draft)) return null;
  return {
    lines: [
      { label: 'First rent', value: formatINR(rent) },
      { label: 'Deposit, given back later', value: formatINR(deposit) },
      ...(upkeep ? [{ label: 'First upkeep', value: formatINR(upkeep) }] : []),
    ],
    total: { label: 'In all', value: formatINR(rent + deposit + (upkeep ?? 0)) },
  };
}

/** A percent as typed ("5", "7.5") in basis points; null when it is not one. */
function percentBp(text: string): number | null {
  return /^\d{1,2}(\.\d{1,2})?$/.test(text.trim()) ? Math.round(Number(text) * 100) : null;
}

const YEARS = ['First year', 'Second year', 'Third year'];

/** The month's rent in each of the lease's first years, once it rises. */
export function rentByYear(draft: OwnerListingDraft): Sum['lines'] {
  const first = parseRupeesToPaise(draft.price);
  const bp = percentBp(draft.rentEscalation);
  const years = Math.min(Number(draft.leaseDuration) || 0, YEARS.length);
  if (first === null || !bp || years < 2) return [];
  const rents = YEARS.slice(0, years).reduce<number[]>((sofar) => {
    const last = sofar.at(-1);
    return [...sofar, last === undefined ? first : Math.round((last * (10_000 + bp)) / 10_000)];
  }, []);
  // Whole rupees: a rise rarely lands on one.
  return rents.map((paise, index) => ({ label: YEARS[index] ?? '', value: formatINR(Math.round(paise / 100) * 100) }));
}

/** What a sale with a tenant earns its buyer in a year. */
export function tenantReturn(draft: OwnerListingDraft): Sum | null {
  const price = parseRupeesToPaise(draft.price);
  const rent = parseRupeesToPaise(draft.currentLeaseRent);
  if (!price || !rent || draft.isPreLeased !== 'yes') return null;
  const yearly = rent * MONTHS_IN_YEAR;
  return {
    lines: [
      { label: 'Rent, a month', value: formatINR(rent) },
      { label: 'Rent, a year', value: formatINR(yearly) },
    ],
    total: { label: `Return on ${formatPropertyPrice(price)}`, value: `${Math.round((yearly * 1000) / price) / 10}% a year` },
  };
}

const SHARING: Record<string, string> = { '1': 'Single', '2': 'Twin sharing', '3': 'Triple sharing', '4': '4 or more sharing' };
export const sharingName = (sharing: string): string => SHARING[sharing] ?? '';

/** What one bed of the first kind of room costs a month, with what is charged on top of its rent. */
export function pgMonth(draft: OwnerListingDraft): (Sum & { title: string; note: string }) | null {
  const room = draft.pgRooms.find((each) => parseRupeesToPaise(each.rent) !== null);
  const rent = room ? parseRupeesToPaise(room.rent) : null;
  const ask = livingAsks(draft);
  // A price for each meal has no monthly amount to add.
  if (!room || rent === null || (ask.food && draft.foodCharges === 'per_meal')) return null;
  const food = ask.foodAmount ? amountOf(draft.foodCharge) : undefined;
  const power = ask.electricityCharge ? amountOf(draft.electricityCharge) : undefined;
  if (food === null || power === null || (!food && !power)) return null;
  const joining = parseRupeesToPaise(draft.moveInCharge);
  const deposit = parseRupeesToPaise(draft.deposit);
  const once = [joining ? `${formatINR(joining)} to join` : '', deposit ? `${formatINR(deposit)} as deposit` : ''].filter(Boolean).join(' and ');
  return {
    title: `${sharingName(room.sharing)}, each month`,
    lines: [
      { label: 'Bed rent', value: formatINR(rent) },
      ...(food ? [{ label: 'Food', value: formatINR(food) }] : []),
      ...(power ? [{ label: 'Electricity', value: formatINR(power) }] : []),
    ],
    total: { label: 'A month', value: formatINR(rent + (food ?? 0) + (power ?? 0)) },
    note: once && `New guests also pay ${once}.`,
  };
}

/** "₹40 a sq ft", for a commercial rent or its upkeep. */
export function perSqft(draft: OwnerListingDraft, text: string): string {
  const paise = parseRupeesToPaise(text);
  const area = givenAreaSqft(draft);
  return paise && area ? `${formatINR(Math.round(paise / 100 / area) * 100)} a sq ft` : '';
}
