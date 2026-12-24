import { BadRequestError } from '../../platform/http/app-error.js';
import { parseDescription, parseFeatures, parseHsnCode, parseSpecs, type ProductSpec } from './product-details.js';
import { parseOptionNames } from './product-groups.js';
import { assertCleanText } from '../../platform/content/word-filter.js';

/**
 * New products from a sheet, checked before anything is written. A mistake
 * names the product it is on: whoever reads it has thousands of rows.
 */
export interface NewProduct {
  skuCode: string;
  name: string;
  brandName: string;
  category: string;
  subcategory: string | null;
  productType: string | null;
  specification: string;
  unit: string;
  gstRateBp: number;
  hsnCode: string | null;
  description: string;
  features: string[];
  specs: ProductSpec[];
  /** The product this is one size or colour of, or null when it stands alone. */
  group: { name: string; optionNames: string[]; values: Record<string, string> } | null;
}

/** A sub-category or type, as much of it as placing a product needs. */
export interface Shelf {
  slug: string;
  categorySlug: string;
  parentSlug: string | null;
}

export const MAX_IMPORT_ROWS = 100;
const MAX_OPTION_VALUE = 60;

const tidy = (value: unknown) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '');

export function parseNewProducts(
  raw: unknown,
  categorySlugs: ReadonlySet<string>,
  shelves: ReadonlyMap<string, Shelf>,
): NewProduct[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_IMPORT_ROWS) {
    throw new BadRequestError('INVALID_ROWS', `Send 1 to ${MAX_IMPORT_ROWS} products at a time.`);
  }
  const rows = raw.map((entry) => {
    const row = (entry ?? {}) as Record<string, unknown>;
    const skuCode = tidy(row.skuCode).toLowerCase();
    try {
      return parseRow(row, skuCode, categorySlugs, shelves);
    } catch (cause) {
      if (cause instanceof BadRequestError) {
        throw new BadRequestError(cause.code, `${skuCode || 'A row with no code'}: ${cause.message}`);
      }
      throw cause;
    }
  });
  if (new Set(rows.map((row) => row.skuCode)).size !== rows.length) {
    throw new BadRequestError('DUPLICATE_ROW', 'A product code is in the sheet twice.');
  }
  return rows;
}

function parseRow(
  row: Record<string, unknown>,
  skuCode: string,
  categorySlugs: ReadonlySet<string>,
  shelves: ReadonlyMap<string, Shelf>,
): NewProduct {
  if (!/^[a-z0-9][a-z0-9_-]{1,39}$/.test(skuCode)) {
    throw new BadRequestError('INVALID_SKU_CODE', 'a code is 2 to 40 letters, numbers, dashes and underscores.');
  }
  const name = tidy(row.name);
  if (name.length < 3 || name.length > 200) throw new BadRequestError('INVALID_NAME', 'a name is 3 to 200 characters.');
  const brandName = tidy(row.brandName);
  if (brandName === '' || brandName.length > 80) throw new BadRequestError('INVALID_BRAND', 'say who makes it.');
  const unit = tidy(row.unit);
  if (unit === '' || unit.length > 40) throw new BadRequestError('INVALID_UNIT', 'say how it is sold: piece, bag, metre.');
  assertCleanText({ name, brandName, unit, specification: tidy(row.specification) });

  const category = tidy(row.category);
  if (!categorySlugs.has(category)) throw new BadRequestError('CATEGORY_NOT_FOUND', `there is no category "${category}".`);
  const subcategory = tidy(row.subcategory) || null;
  if (subcategory !== null) {
    const shelf = shelves.get(subcategory);
    if (shelf === undefined || shelf.categorySlug !== category || shelf.parentSlug !== null) {
      throw new BadRequestError('SUBCATEGORY_NOT_IN_CATEGORY', `"${subcategory}" is not a sub-category of ${category}.`);
    }
  }
  const productType = tidy(row.productType) || null;
  if (productType !== null && (subcategory === null || shelves.get(productType)?.parentSlug !== subcategory)) {
    throw new BadRequestError('TYPE_NOT_IN_SUBCATEGORY', `"${productType}" is not a type of its sub-category.`);
  }

  const gstRateBp = row.gstRateBp;
  if (typeof gstRateBp !== 'number' || !Number.isInteger(gstRateBp) || gstRateBp < 0 || gstRateBp > 10_000) {
    throw new BadRequestError('INVALID_GST_RATE', 'GST is whole basis points between 0 and 10000.');
  }

  return {
    skuCode,
    name,
    brandName,
    category,
    subcategory,
    productType,
    specification: tidy(row.specification).slice(0, 200),
    unit,
    gstRateBp,
    hsnCode: parseHsnCode(row.hsnCode),
    description: parseDescription(row.description ?? ''),
    features: parseFeatures(row.features ?? []),
    specs: parseSpecs(row.specs ?? []),
    group: parseGroup(row.group),
  };
}

function parseGroup(raw: unknown): NewProduct['group'] {
  if (raw === undefined || raw === null) return null;
  const body = raw as Record<string, unknown>;
  const name = tidy(body.name);
  if (name.length < 3 || name.length > 200) {
    throw new BadRequestError('INVALID_GROUP', 'a group name is 3 to 200 characters.');
  }
  const options = Array.isArray(body.options) ? (body.options as unknown[]) : [];
  const pairs = options.map((each) => (each ?? {}) as Record<string, unknown>);
  const optionNames = parseOptionNames(pairs.map((pair) => pair.name));
  const values: Record<string, string> = {};
  for (const [index, optionName] of optionNames.entries()) {
    const value = tidy(pairs[index]?.value);
    if (value === '' || value.length > MAX_OPTION_VALUE) {
      throw new BadRequestError('MISSING_OPTION_VALUE', `${optionName} needs a value, up to ${MAX_OPTION_VALUE} characters.`);
    }
    values[optionName] = value;
  }
  assertCleanText({ groupName: name, optionValues: Object.values(values).join(', ') });
  return { name, optionNames, values };
}

/** The key a new brand gets: "L&T Electrical" is `l_t_electrical`. */
export function brandSlug(name: string): string {
  const slug = name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 56);
  return slug.length >= 2 ? slug : `brand_${slug || 'x'}`;
}
