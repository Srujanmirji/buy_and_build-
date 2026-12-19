import type { AdminSubcategory, Category, ImportProductsRequest } from '@buybuild/contracts/types';
import { csvOf, parseCsv, readDetail, tidyCell } from './product-sheet';

/** The sheet of new products: one row each, saved from Excel as CSV. */
export type NewProduct = ImportProductsRequest['items'][number];

const COLUMNS = [
  'Product code',
  'Product',
  'Brand',
  'Size',
  'Category',
  'Unit',
  'GST %',
  'HSN code',
  'Description',
  'Key features',
  'Specifications',
  'Group',
  'Options',
] as const;
type Column = (typeof COLUMNS)[number];
const REQUIRED: readonly Column[] = ['Product code', 'Product', 'Brand', 'Category', 'Unit', 'GST %'];

/** An empty sheet with one example, so the columns explain themselves. */
export function newProductsTemplate(): string {
  return csvOf([
    [...COLUMNS],
    [
      'example-elbow-1',
      'CPVC Elbow 1 inch',
      'Example Brand',
      '1 inch',
      'Sanitary & Plumbing > Pipes & Fittings',
      'piece',
      '18',
      '',
      'An elbow fitting for turning a water line.',
      'For hot and cold water | CPVC material',
      'Size: 1 inch | Standard: ASTM D2846',
      'CPVC Elbow',
      'Size: 1 inch',
    ],
  ]);
}

export interface NewProductsPlan {
  products: NewProduct[];
  /** Codes already in the catalogue: left as they are. */
  alreadyThere: number;
  newBrands: string[];
  groupCount: number;
  problems: string[];
}

export interface KnownCatalogue {
  skuCodes: ReadonlySet<string>;
  brandNames: readonly string[];
  categories: readonly Category[];
  subcategories: readonly AdminSubcategory[];
}

type Place = Pick<NewProduct, 'category' | 'subcategory' | 'productType'>;

const key = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/** "Sanitary & Plumbing > Pipes & Fittings > CPVC Pipes" to the shelf it names. */
function shelfFinder({ categories, subcategories }: KnownCatalogue): (path: string) => Place | null {
  return (path) => {
    const [first = '', second, third, ...rest] = path.split('>').map(key);
    if (rest.length > 0) return null;
    const category = categories.find((each) => key(each.name) === first);
    if (!category) return null;
    if (second === undefined) return { category: category.slug };
    const sub = subcategories.find(
      (each) => each.categorySlug === category.slug && !each.parentSlug && key(each.name) === second,
    );
    if (!sub) return null;
    if (third === undefined) return { category: category.slug, subcategory: sub.slug };
    const type = subcategories.find((each) => each.parentSlug === sub.slug && key(each.name) === third);
    return type ? { category: category.slug, subcategory: sub.slug, productType: type.slug } : null;
  };
}

/** What uploading this sheet would add. A row with a mistake is named and left out. */
export function planNewProducts(text: string, known: KnownCatalogue): NewProductsPlan {
  const [header = [], ...rows] = parseCsv(text);
  const names = header.map(key);
  const at = new Map(COLUMNS.map((column) => [column, names.indexOf(key(column))]));
  const missing = REQUIRED.filter((column) => (at.get(column) ?? -1) < 0);
  const plan: NewProductsPlan = { products: [], alreadyThere: 0, newBrands: [], groupCount: 0, problems: [] };
  if (missing.length > 0) {
    plan.problems.push(`The sheet has no ${missing.join(', ')} column. Download the empty sheet here and fill that in.`);
    return plan;
  }

  const placeOf = shelfFinder(known);
  const brands = new Set(known.brandNames.map(key));
  const seen = new Set<string>();
  const groups = new Map<string, string>();
  const combinations = new Set<string>();

  rows.forEach((row, index) => {
    const line = index + 2;
    const cell = (column: Column) => tidyCell(row[at.get(column) ?? -1] ?? '');
    if (COLUMNS.every((column) => cell(column) === '')) return;

    const code = cell('Product code').toLowerCase();
    const fail = (problem: string) => void plan.problems.push(`Row ${line}${code === '' ? '' : ` (${code})`}: ${problem}`);
    if (!/^[a-z0-9][a-z0-9_-]{1,39}$/.test(code)) {
      return fail('a product code is 2 to 40 letters, numbers, dashes and underscores.');
    }
    if (seen.has(code)) return fail('this code is in the sheet twice.');
    seen.add(code);
    if (known.skuCodes.has(code)) {
      plan.alreadyThere += 1;
      return;
    }

    const empty = REQUIRED.find((column) => cell(column) === '');
    if (empty) return fail(`${empty} is empty.`);
    if (cell('Product').length < 3 || cell('Product').length > 200) return fail('a product name is 3 to 200 characters.');
    const place = placeOf(cell('Category'));
    if (place === null) return fail(`there is no category "${cell('Category')}".`);
    const gst = Number(cell('GST %').replace('%', ''));
    if (!Number.isFinite(gst) || gst < 0 || gst > 100) return fail(`"${cell('GST %')}" is not a GST rate, like 18.`);

    const details = { skuCode: code };
    for (const [column, field] of [
      ['HSN code', 'hsnCode'],
      ['Description', 'description'],
      ['Key features', 'features'],
      ['Specifications', 'specs'],
    ] as const) {
      const problem = cell(column) === '' ? null : readDetail(field, cell(column), details);
      if (problem !== null) return fail(problem);
    }

    const group = cell('Group');
    const options = cell('Options')
      .split(/\||\n/)
      .map((part) => part.trim())
      .filter((part) => part !== '')
      .map((part) => ({ name: part.slice(0, Math.max(part.indexOf(':'), 0)).trim(), value: part.slice(part.indexOf(':') + 1).trim() }));
    if ((group === '') !== (options.length === 0)) return fail('fill in both Group and Options, or neither.');
    if (options.some((option) => option.name === '' || option.value === '') || options.length > 3) {
      return fail('write Options as "Size: 1 inch", up to 3 of them with | between.');
    }
    if (group !== '') {
      const groupKey = [key(group), key(cell('Brand')), place.category].join('\n');
      const optionNames = options.map((option) => option.name).join(', ');
      const before = groups.get(groupKey);
      if (before !== undefined && before !== optionNames) {
        return fail(`"${group}" has the options ${before} on another row. Use the same ones, in that order.`);
      }
      const combination = [groupKey, ...options.map((option) => key(option.value))].join('\n');
      if (combinations.has(combination)) {
        return fail(`"${group}" already has ${options.map((option) => option.value).join(' / ')} on another row.`);
      }
      groups.set(groupKey, optionNames);
      combinations.add(combination);
    }

    const brand = cell('Brand');
    if (!brands.has(key(brand))) {
      brands.add(key(brand));
      plan.newBrands.push(brand);
    }
    plan.products.push({
      ...details,
      name: cell('Product'),
      brandName: brand,
      ...place,
      specification: cell('Size'),
      unit: cell('Unit'),
      gstRateBp: Math.round(gst * 100),
      ...(group === '' ? {} : { group: { name: group, options } }),
    });
  });

  plan.groupCount = groups.size;
  return plan;
}
