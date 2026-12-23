import type { ListedProduct, SellerApplication, SellerBusinessForm, SellerSellingTypeForm, SellingType } from './types';

/**
 * The seller application as far as it has been filled in, kept in this
 * browser so a reload, or "Save & Continue Later", does not lose it.
 *
 * "Save Draft" used to show "saved" and keep nothing: reloading the page sent
 * an applicant back to step one with every answer gone.
 *
 * Identity is never kept here, nor the business PAN or bank details: Aadhaar
 * and PAN numbers do not belong in browser storage, where anything else on the
 * device could read them. The applicant types those again; their uploaded
 * documents are on the server already. Kept per account after the application
 * is sent, in case the reviewer asks for more, and cleared on sign-out and
 * once it is approved.
 */
export const APPLICATION_DRAFT_KEY = 'buybuild_seller_application_draft_v1';

export type ApplicationDraft = Pick<SellerApplication, 'selling'> & Partial<Pick<SellerApplication, 'business' | 'listing'>>;

interface StoredDraft extends ApplicationDraft {
  userId: string;
}

const SELLING_TYPES: readonly SellingType[] = ['materials', 'properties']; // old drafts that held 'services' lose it on load

/** Those of these selling types the form still offers. */
export function offeredTypes(types: unknown): SellingType[] {
  return Array.isArray(types)
    ? types.filter((type): type is SellingType => SELLING_TYPES.includes(type as SellingType))
    : [];
}

export function saveApplicationDraft(userId: string, application: SellerApplication): void {
  const business = application.business ? withoutPan(application.business) : undefined;
  const stored: StoredDraft = {
    userId,
    selling: application.selling,
    ...(business ? { business } : {}),
    ...(application.listing ? { listing: application.listing } : {}),
  };
  try {
    localStorage.setItem(APPLICATION_DRAFT_KEY, JSON.stringify(stored));
  } catch {
    // Storage full or switched off: the form still works, it just is not kept.
  }
}

/** This account's draft, or null. Storage is user-writable, so every field is checked. */
export function loadApplicationDraft(userId: string): ApplicationDraft | null {
  let raw: unknown;
  try {
    raw = JSON.parse(localStorage.getItem(APPLICATION_DRAFT_KEY) ?? 'null');
  } catch {
    return null;
  }
  if (!isRecord(raw) || raw.userId !== userId || !isRecord(raw.selling)) return null;

  const selectedTypes = offeredTypes(raw.selling.selectedTypes);
  const selling = { ...(raw.selling as unknown as SellerSellingTypeForm), selectedTypes };

  const business = isRecord(raw.business) ? withoutPan(raw.business as unknown as SellerBusinessForm) : undefined;

  const listing = isRecord(raw.listing)
    ? {
        pincodes: stringsOf(raw.listing.pincodes).filter((pincode) => /^[1-9][0-9]{5}$/.test(pincode)),
        products: Array.isArray(raw.listing.products) ? raw.listing.products.filter(isListedProduct) : [],
      }
    : undefined;

  return { selling, ...(business ? { business } : {}), ...(listing ? { listing } : {}) };
}

export function clearApplicationDraft(): void {
  try {
    localStorage.removeItem(APPLICATION_DRAFT_KEY);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}

function withoutPan(business: SellerBusinessForm): SellerBusinessForm {
  const rest = { ...business };
  delete rest.businessPan;
  return rest;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringsOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((each): each is string => typeof each === 'string') : [];
}

function isListedProduct(value: unknown): value is ListedProduct {
  if (!isRecord(value)) return false;
  const optionalString = (key: string) => value[key] === undefined || typeof value[key] === 'string';
  return (
    typeof value.skuId === 'string' &&
    typeof value.name === 'string' &&
    typeof value.brand === 'string' &&
    typeof value.unit === 'string' &&
    typeof value.priceText === 'string' &&
    ['stockText', 'dispatchText', 'optionLabel', 'groupName', 'optionText'].every(optionalString)
  );
}
