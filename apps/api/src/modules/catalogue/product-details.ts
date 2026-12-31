import { BadRequestError } from '../../platform/http/app-error.js';
import { isProductPhotoUrl } from './product-photos.js';
import { assertCleanText } from '../../platform/content/word-filter.js';

/**
 * A product's specifications, description, key features and HSN code, as the admin types
 * them: checked here so a buyer never sees a half-filled row, a label with no
 * value, or a tax code an invoice would reject. The limits match
 * SaveProductRequest in openapi.yaml.
 */
export interface ProductSpec {
  label: string;
  value: string;
}

const MAX_SPECS = 30;
const MAX_LABEL = 60;
const MAX_VALUE = 200;
const MAX_DESCRIPTION = 2000;
const MAX_FEATURES = 10;
const MAX_FEATURE = 120;

const trimmed = (value: unknown) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '');

/**
 * The whole list, in order. A row left completely blank is dropped (the
 * console's last empty row); a row with only one half filled in is refused,
 * because "Grade:" with nothing after it tells a buyer nothing.
 */
export function parseSpecs(raw: unknown): ProductSpec[] {
  if (!Array.isArray(raw)) {
    throw new BadRequestError('INVALID_SPECS', 'Specifications are a list of labels and values.');
  }

  const specs: ProductSpec[] = [];
  for (const entry of raw) {
    const row = (entry ?? {}) as Record<string, unknown>;
    const label = trimmed(row.label);
    const value = trimmed(row.value);
    if (label === '' && value === '') continue;
    if (label === '' || value === '') {
      throw new BadRequestError(
        'INCOMPLETE_SPEC',
        `Every specification needs both a label and a value${label ? ` ("${label}" has no value)` : ''}.`,
      );
    }
    if (label.length > MAX_LABEL || value.length > MAX_VALUE) {
      throw new BadRequestError(
        'SPEC_TOO_LONG',
        `Keep a label under ${MAX_LABEL} characters and a value under ${MAX_VALUE}.`,
      );
    }
    specs.push({ label, value });
  }

  if (specs.length > MAX_SPECS) {
    throw new BadRequestError('TOO_MANY_SPECS', `Up to ${MAX_SPECS} specifications per product.`);
  }
  const labels = new Set(specs.map((spec) => spec.label.toLowerCase()));
  if (labels.size !== specs.length) {
    throw new BadRequestError('DUPLICATE_SPEC', 'Each specification label can appear only once.');
  }
  const written = specs.map((spec) => `${spec.label}: ${spec.value}`);
  assertCleanText({ specifications: written.join(', ') });
  return specs;
}

/** Paragraph breaks kept, trailing spaces gone; empty is allowed and means none. */
export function parseDescription(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new BadRequestError('INVALID_DESCRIPTION', 'A description is text.');
  }
  const description = raw.replace(/\r\n/g, '\n').replace(/(?<![ \t])[ \t]+$/gm, '').trim();
  if (description.length > MAX_DESCRIPTION) {
    throw new BadRequestError(
      'DESCRIPTION_TOO_LONG',
      `Keep the description under ${MAX_DESCRIPTION} characters.`,
    );
  }
  assertCleanText({ description });
  return description;
}

const MAX_IMAGES = 8;

/**
 * More photos for the gallery: https addresses or photos uploaded to us, one per line in the admin,
 * blank lines dropped, the same address once, up to eight.
 */
export function parseImages(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    throw new BadRequestError('INVALID_IMAGES', 'More photos are a list of addresses.');
  }
  const images = raw.map((entry) => (typeof entry === 'string' ? entry.trim() : '')).filter((url) => url !== '');
  const bad = images.find((url) => !/^https:\/\/\S{1,490}$/i.test(url) && !isProductPhotoUrl(url));
  if (bad !== undefined) {
    throw new BadRequestError('INVALID_IMAGE_URL', `A photo address has to start with https:// ("${bad.slice(0, 60)}").`);
  }
  if (images.length > MAX_IMAGES) {
    throw new BadRequestError('TOO_MANY_IMAGES', `Up to ${MAX_IMAGES} more photos per product.`);
  }
  return [...new Set(images)];
}

/**
 * Key features: one short line each, in order. Blank lines are dropped (the
 * console's last empty row); the same line twice is refused.
 */
export function parseFeatures(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    throw new BadRequestError('INVALID_FEATURES', 'Key features are a list of short lines.');
  }
  const features = raw.map(trimmed).filter((feature) => feature !== '');
  if (features.some((feature) => feature.length > MAX_FEATURE)) {
    throw new BadRequestError('FEATURE_TOO_LONG', `Keep each key feature under ${MAX_FEATURE} characters.`);
  }
  if (features.length > MAX_FEATURES) {
    throw new BadRequestError('TOO_MANY_FEATURES', `Up to ${MAX_FEATURES} key features per product.`);
  }
  if (new Set(features.map((feature) => feature.toLowerCase())).size !== features.length) {
    throw new BadRequestError('DUPLICATE_FEATURE', 'Each key feature can appear only once.');
  }
  assertCleanText({ keyFeatures: features.join(', ') });
  return features;
}

/** 4, 6 or 8 digits as invoices print them; spaces typed in the middle are ignored. Null or empty clears it. */
export function parseHsnCode(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'string') {
    throw new BadRequestError('INVALID_HSN_CODE', 'An HSN code is 4 to 8 digits, like 2523.');
  }
  const code = raw.replace(/\s+/g, '');
  if (code === '') return null;
  if (!/^[0-9]{4,8}$/.test(code)) {
    throw new BadRequestError('INVALID_HSN_CODE', 'An HSN code is 4 to 8 digits, like 2523.');
  }
  return code;
}

/** What one row of the details sheet changes. A field left out is kept. */
export interface ProductDetailsChange {
  skuCode: string;
  description?: string;
  features?: string[];
  specs?: ProductSpec[];
  hsnCode?: string;
}

/** Enough for a few seconds' work, and a body the API accepts. */
export const MAX_DETAIL_ROWS = 100;

/**
 * Rows of the details sheet. A mistake names the product it is on, because
 * whoever reads it has a sheet of six hundred in front of them.
 */
export function parseDetailRows(raw: unknown): ProductDetailsChange[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_DETAIL_ROWS) {
    throw new BadRequestError('INVALID_ROWS', `Send 1 to ${MAX_DETAIL_ROWS} products at a time.`);
  }
  const rows = raw.map((entry) => {
    const row = (entry ?? {}) as Record<string, unknown>;
    const skuCode = typeof row.skuCode === 'string' ? row.skuCode.trim().toLowerCase() : '';
    if (skuCode === '') throw new BadRequestError('INVALID_ROWS', 'Every row needs a product code.');
    try {
      const hsnCode = row.hsnCode === undefined ? null : parseHsnCode(row.hsnCode);
      return {
        skuCode,
        ...(row.description === undefined ? {} : { description: parseDescription(row.description) }),
        ...(row.features === undefined ? {} : { features: parseFeatures(row.features) }),
        ...(row.specs === undefined ? {} : { specs: parseSpecs(row.specs) }),
        ...(hsnCode === null ? {} : { hsnCode }),
      };
    } catch (cause) {
      if (cause instanceof BadRequestError) throw new BadRequestError(cause.code, `${skuCode}: ${cause.message}`);
      throw cause;
    }
  });
  if (new Set(rows.map((row) => row.skuCode)).size !== rows.length) {
    throw new BadRequestError('DUPLICATE_ROW', 'A product is in the sheet twice.');
  }
  return rows;
}
