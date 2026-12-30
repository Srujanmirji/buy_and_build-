import type { ListingLegalDocs, OwnedListing, UpdateListingRequest } from '@buybuild/contracts/types';
import type { ListingFields } from './listing-request.ts';
import { LAND_TYPES } from './listing-strength.ts';
import type { OwnerListingDraft } from './post-property.ts';

/**
 * The review step (onboarding PR 6b): when buyers may visit, who shows it,
 * a second number, the papers the owner says they hold, and an owner's own
 * choices. Each is asked only where the server takes it: it refuses any of
 * them elsewhere, a false included.
 */
export type VisitDays = 'everyday' | 'weekdays' | 'weekends';
export type ShownBy = NonNullable<OwnedListing['shownBy']>;
export type Khata = NonNullable<ListingLegalDocs['khata']>;
export type HeldDoc = Exclude<keyof ListingLegalDocs, 'khata'>;

export const VISIT_DAY_OPTIONS: ReadonlyArray<{ value: VisitDays; label: string }> = [
  { value: 'everyday', label: 'Every day' },
  { value: 'weekdays', label: 'Weekdays' },
  { value: 'weekends', label: 'Weekends' },
];

export const SHOWN_BY_OPTIONS: ReadonlyArray<{ value: ShownBy; label: string }> = [
  { value: 'owner', label: 'I will' },
  { value: 'neighbour', label: 'A neighbour' },
  { value: 'friend_relative', label: 'A friend or relative' },
  { value: 'security', label: 'The security guard' },
  { value: 'tenant', label: 'The current tenant' },
  { value: 'other', label: 'Someone else' },
];

export const KHATA_OPTIONS: ReadonlyArray<{ value: Khata; label: string }> = [
  { value: 'a_khata', label: 'A khata' },
  { value: 'b_khata', label: 'B khata' },
  { value: 'e_khata', label: 'E-khata' },
  { value: 'none', label: 'Not applicable' },
];

/** In the order a buyer's lawyer asks for them. */
export const HELD_DOC_OPTIONS: ReadonlyArray<{ value: HeldDoc; label: string }> = [
  { value: 'saleDeed', label: 'Sale deed' },
  { value: 'allotmentLetter', label: 'Allotment letter' },
  { value: 'propertyTaxPaid', label: 'Property tax paid up to date' },
  { value: 'occupancyCertificate', label: 'Occupancy certificate' },
  { value: 'encumbranceCertificate', label: 'Encumbrance certificate' },
  { value: 'conversionCertificate', label: 'Land conversion certificate' },
];

type Kind = Pick<OwnerListingDraft, 'propertyType' | 'purpose' | 'occupancy'>;

/** Who shows it and a second number: not a PG, a flatmate listing or land (the API's V6, V7). */
export const asksShowing = (draft: Kind) =>
  !LAND_TYPES.has(draft.propertyType) && draft.propertyType !== 'pg' && !(draft.purpose === 'rent' && draft.occupancy === 'flatmates');
export const asksPapers = (draft: Pick<OwnerListingDraft, 'purpose'>) => draft.purpose === 'sale';
export const asksReraApproval = (draft: Pick<OwnerListingDraft, 'propertyType'>) => LAND_TYPES.has(draft.propertyType);
/** Khata is a Karnataka record; asked there, or while the state is not known yet. */
export const asksKhata = (draft: Pick<OwnerListingDraft, 'purpose' | 'state'>) =>
  asksPapers(draft) && ['', 'karnataka'].includes(draft.state.trim().toLowerCase());

/** The API's Indian mobile: ten digits starting 6 to 9. */
const INDIAN_MOBILE = /^[6-9]\d{9}$/;
const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;
/** The last ten digits, so +91 98450 12345 and 9845012345 compare equal. */
const tenDigits = (phone: string) => phone.replace(/\D/g, '').slice(-10);

/** What is wrong on the review step. `accountPhone` is the signed-in number, when known. */
export function reviewErrors(
  draft: OwnerListingDraft,
  accountPhone?: string,
): Partial<Record<keyof OwnerListingDraft, string>> {
  const errors: Partial<Record<keyof OwnerListingDraft, string>> = {};
  if (draft.visitDays !== '' && !draft.visitAllDay) {
    if (!HH_MM.test(draft.visitFrom) || !HH_MM.test(draft.visitTo)) {
      errors.visitFrom = 'Give a start and an end time, e.g. 10:00 and 18:00, or choose “Any time of day”.';
    } else if (draft.visitFrom >= draft.visitTo) {
      // HH:MM compares correctly as text, as on the server.
      errors.visitTo = 'The end time must be after the start time.';
    }
  }
  const phone = draft.secondaryPhone.replace(/\D/g, '');
  if (asksShowing(draft) && phone !== '') {
    if (!INDIAN_MOBILE.test(phone)) {
      errors.secondaryPhone = 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9, or leave it empty.';
    } else if (accountPhone && tenDigits(accountPhone) === phone) {
      errors.secondaryPhone = 'That is the number you sign in with. Give a different one, or leave it empty.';
    }
  }
  return errors;
}

type ReviewFields = Pick<
  ListingFields,
  'visitAvailability' | 'shownBy' | 'secondaryPhone' | 'legalDocs' | 'reraApproved' | 'isExclusive' | 'shareWithAgents'
>;

/** Times the server takes: both given, in order. */
const isTimePair = (from: string, to: string) => HH_MM.test(from) && HH_MM.test(to) && from < to;

/**
 * The review answers as the shared request takes them; anything not asked of
 * this kind is left out. Half-typed times or a number that is not a mobile yet
 * are held back too, like refused text on the photos step: an earlier step's
 * save must not fail on them, and the review step itself does not let them through.
 */
export function reviewFields(draft: OwnerListingDraft): ReviewFields {
  const isOwner = draft.role === 'owner';
  const phone = draft.secondaryPhone.replace(/\D/g, '');
  const days = draft.visitDays;
  return {
    // All day sends no times: the server refuses the pair.
    visitAvailability:
      days === ''
        ? undefined
        : draft.visitAllDay
          ? { days, allDay: true }
          : isTimePair(draft.visitFrom, draft.visitTo)
            ? { days, allDay: false, from: draft.visitFrom, to: draft.visitTo }
            : undefined,
    shownBy: asksShowing(draft) ? draft.shownBy || undefined : undefined,
    secondaryPhone: asksShowing(draft) && INDIAN_MOBILE.test(phone) ? `+91${phone}` : undefined,
    legalDocs: asksPapers(draft) ? legalDocsOf(draft) : undefined,
    reraApproved: asksReraApproval(draft) && draft.reraApproved !== '' ? draft.reraApproved === 'yes' : undefined,
    isExclusive: isOwner ? draft.isExclusive : undefined,
    shareWithAgents: isOwner ? !draft.noBrokerResponses : undefined,
  };
}

/** Only the ticked papers, and the khata where it is asked; nothing said is nothing sent. */
function legalDocsOf(draft: OwnerListingDraft): ListingLegalDocs | undefined {
  const docs: ListingLegalDocs = {
    ...(asksKhata(draft) && draft.khata ? { khata: draft.khata } : {}),
    ...Object.fromEntries(draft.heldDocs.map((doc) => [doc, true])),
  };
  return Object.keys(docs).length > 0 ? docs : undefined;
}

/**
 * An answer rubbed out on the review step is cleared on the server draft,
 * as the RERA number is; one left unsaid on a kind that never asks it is not sent,
 * save RERA approval, which the server takes as null on any kind.
 */
export function clearedReview(draft: OwnerListingDraft, patch: UpdateListingRequest): UpdateListingRequest {
  return {
    ...patch,
    visitAvailability: patch.visitAvailability ?? null,
    ...(asksShowing(draft) ? { shownBy: patch.shownBy ?? null, secondaryPhone: patch.secondaryPhone ?? null } : {}),
    ...(asksPapers(draft) ? { legalDocs: patch.legalDocs ?? null } : {}),
    // Null clears it on any kind: a plot answer left on a draft that is now a flat must not stay.
    reraApproved: patch.reraApproved ?? null,
  };
}

/** A saved draft's review answers as the form holds them. */
export function reviewFromListing(owned: OwnedListing): Partial<OwnerListingDraft> {
  const l = owned.listing;
  const visit = l.visitAvailability;
  return {
    visitDays: visit?.days ?? '',
    visitAllDay: visit ? visit.allDay : true,
    visitFrom: visit?.from ?? '',
    visitTo: visit?.to ?? '',
    shownBy: owned.shownBy ?? '',
    secondaryPhone: owned.secondaryPhone ? tenDigits(owned.secondaryPhone) : '',
    khata: l.legalDocs?.khata ?? '',
    heldDocs: HELD_DOC_OPTIONS.filter((option) => l.legalDocs?.[option.value] === true).map((option) => option.value),
    reraApproved: l.reraApproved == null ? '' : l.reraApproved ? 'yes' : 'no',
    isExclusive: owned.isExclusive === true,
    // Either field saying no to agents is a no: the safer reading of an older draft.
    noBrokerResponses: owned.noBrokerResponses === true || l.shareWithAgents === false,
  };
}

/** Restores the review answers of a draft saved in this browser, keeping only values this form offers. */
export function restoreReview(draft: OwnerListingDraft): Partial<OwnerListingDraft> {
  const offers = <T extends string>(options: ReadonlyArray<{ value: T }>, value: string) =>
    options.some((option) => option.value === value);
  return {
    visitDays: offers(VISIT_DAY_OPTIONS, draft.visitDays) ? draft.visitDays : '',
    shownBy: offers(SHOWN_BY_OPTIONS, draft.shownBy) ? draft.shownBy : '',
    khata: offers(KHATA_OPTIONS, draft.khata) ? draft.khata : '',
    heldDocs: Array.isArray(draft.heldDocs) ? draft.heldDocs.filter((doc) => offers(HELD_DOC_OPTIONS, doc)) : [],
    reraApproved: ['', 'yes', 'no'].includes(draft.reraApproved) ? draft.reraApproved : '',
  };
}

/** "Weekdays, 10:00–18:00" or "Every day, any time". */
export function visitLabel(visit: { days: VisitDays; allDay: boolean; from?: string; to?: string }): string {
  const days = VISIT_DAY_OPTIONS.find((option) => option.value === visit.days)?.label ?? visit.days;
  return visit.allDay || !visit.from || !visit.to ? `${days}, any time` : `${days}, ${visit.from}–${visit.to}`;
}
