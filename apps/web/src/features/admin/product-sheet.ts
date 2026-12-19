import type { ProductDetailsRow, SetProductDetailsRequest } from '@buybuild/contracts/types';

/**
 * The details sheet: one row per product, opened and filled in Excel, saved
 * back as CSV. Reading and writing it is here, apart from the screen.
 */
export type DetailsChange = SetProductDetailsRequest['items'][number];
export type DetailField = 'hsnCode' | 'description' | 'features' | 'specs';

const COLUMNS = [
  'Product code',
  'Product',
  'Brand',
  'Size',
  'Category',
  'Unit',
  'HSN code',
  'Description',
  'Key features',
  'Specifications',
  'Photos',
] as const;

const FILLED: ReadonlyArray<{ column: (typeof COLUMNS)[number]; field: DetailField; label: string }> = [
  { column: 'HSN code', field: 'hsnCode', label: 'HSN codes' },
  { column: 'Description', field: 'description', label: 'descriptions' },
  { column: 'Key features', field: 'features', label: 'key features' },
  { column: 'Specifications', field: 'specs', label: 'specifications' },
];

/** Several features or specifications in one cell. */
const SEPARATOR = ' | ';

/** A cell Excel would run as a formula is kept as text, and read back without the mark. */
const FORMULA = /^\s*[=+\-@]/;

function cell(value: string): string {
  const safe = FORMULA.test(value) ? `'${value}` : value;
  return /[",\r\n;\t]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function makeSheet(products: readonly ProductDetailsRow[]): string {
  const rows = products.map((product) => [
    product.skuCode,
    product.name,
    product.brandName,
    product.specification,
    [product.categoryName, product.subcategoryName, product.productTypeName].filter(Boolean).join(' > '),
    product.unit,
    product.hsnCode ?? '',
    product.description,
    product.features.join(SEPARATOR),
    product.specs.map((spec) => `${spec.label}: ${spec.value}`).join(SEPARATOR),
    String(product.photoCount),
  ]);
  return csvOf([[...COLUMNS], ...rows]);
}

/** Rows of cells as a CSV file. The mark at the start is how Excel knows ₹ and × are not gibberish. */
export function csvOf(rows: readonly (readonly string[])[]): string {
  return `\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}

/** Excel saves "CSV UTF-8" or the older Windows text, depending on what was picked. */
export function decodeSheet(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Rows of cells: quoted cells may hold commas, quotes and new lines. Blank lines are kept, so row numbers match Excel's. */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '');
  // Excel writes semicolons where the computer's region uses a decimal comma.
  const firstLine = source.slice(0, source.search(/\r|\n|$/));
  const separator = [',', ';', '\t'].reduce((best, each) =>
    firstLine.split(each).length > firstLine.split(best).length ? each : best,
  );

  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let isQuoted = false;
  for (let at = 0; at < source.length; at += 1) {
    const char = source.charAt(at);
    if (isQuoted) {
      if (char !== '"') value += char;
      else if (source.charAt(at + 1) === '"') {
        value += '"';
        at += 1;
      } else isQuoted = false;
    } else if (char === '"' && value === '') isQuoted = true;
    else if (char === separator) {
      row.push(value);
      value = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source.charAt(at + 1) === '\n') at += 1;
      rows.push([...row, value]);
      row = [];
      value = '';
    } else value += char;
  }
  if (value !== '' || row.length > 0) rows.push([...row, value]);
  return rows;
}

const list = (text: string) =>
  text
    .split(/\||\n/)
    .map((part) => part.trim().replace(/\s+/g, ' '))
    .filter((part) => part !== '');

/** A cell as typed: ends trimmed, and the mark that stops Excel running it as a formula taken off. */
export const tidyCell = (text: string) =>
  text.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').trim().replace(/^'(?=\s*[=+\-@])/, '');

/** Compared by value: the server does not promise the order of an object's keys. */
const comparable = (value: ProductDetailsRow[DetailField] | undefined) =>
  JSON.stringify(Array.isArray(value) ? value.map((each) => (typeof each === 'string' ? each : [each.label, each.value])) : value);

export interface SheetPlan {
  changes: DetailsChange[];
  /** How many products get each thing, for the summary: "600 descriptions". */
  counts: { label: string; added: number; replaced: number }[];
  problems: string[];
}

/**
 * What uploading this sheet would do. An empty cell changes nothing, and a
 * cell that matches what is stored is not sent, so the same sheet can be
 * uploaded again after a failure.
 */
export function planSheet(text: string, products: readonly ProductDetailsRow[]): SheetPlan {
  const [header = [], ...rows] = parseCsv(text);
  const names = header.map((name) => name.trim().toLowerCase());
  const codeAt = names.indexOf('product code');
  const filled = FILLED.map((each) => ({ ...each, at: names.indexOf(each.column.toLowerCase()) })).filter(
    ({ at }) => at >= 0,
  );
  if (codeAt < 0 || filled.length === 0) {
    return {
      changes: [],
      counts: [],
      problems: ['This is not the details sheet. Download the sheet here, fill it in, and save it as CSV.'],
    };
  }

  const known = new Map(products.map((product) => [product.skuCode, product]));
  const seen = new Set<string>();
  const problems: string[] = [];
  const changes: DetailsChange[] = [];
  const counts = new Map(filled.map(({ field, label }) => [field, { label, added: 0, replaced: 0 }]));

  rows.forEach((row, index) => {
    const line = index + 2;
    const code = (row[codeAt] ?? '').trim().toLowerCase();
    const values = filled.map(({ field, at }) => ({
      field,
      value: tidyCell(row[at] ?? ''),
    }));
    if (values.every(({ value }) => value === '')) return;

    const product = known.get(code);
    if (product === undefined) {
      problems.push(`Row ${line}: ${code === '' ? 'no product code' : `there is no product "${code}" on sale`}.`);
      return;
    }
    if (seen.has(code)) {
      problems.push(`Row ${line}: ${code} is in the sheet twice.`);
      return;
    }
    seen.add(code);

    const change: DetailsChange = { skuCode: code };
    for (const { field, value } of values) {
      if (value === '') continue;
      const problem = readDetail(field, value, change);
      if (problem !== null) {
        problems.push(`Row ${line} (${code}): ${problem}`);
        continue;
      }
      const before = product[field];
      if (comparable(before) === comparable(change[field])) {
        delete change[field];
        continue;
      }
      const count = counts.get(field);
      if (count) count[before === null || before.length === 0 ? 'added' : 'replaced'] += 1;
    }
    if (Object.keys(change).length > 1) changes.push(change);
  });

  return {
    changes,
    counts: [...counts.values()].filter((count) => count.added + count.replaced > 0),
    problems,
  };
}

/** Puts a cell on the change, or says what is wrong with it. The server checks again. */
export function readDetail(field: DetailField, value: string, change: DetailsChange): string | null {
  if (field === 'hsnCode') {
    const code = value.replace(/\s+/g, '');
    if (!/^[0-9]{4,8}$/.test(code)) return `"${value}" is not an HSN code (4 to 8 digits).`;
    change.hsnCode = code;
  } else if (field === 'description') {
    if (value.length > 2000) return 'the description is over 2000 characters.';
    change.description = value;
  } else if (field === 'features') {
    const features = list(value);
    if (features.length > 10) return 'there are more than 10 key features.';
    if (features.some((feature) => feature.length > 120)) return 'a key feature is over 120 characters.';
    if (new Set(features.map((feature) => feature.toLowerCase())).size !== features.length) {
      return 'a key feature is written twice.';
    }
    change.features = features;
  } else {
    const specs = list(value).map((part) => {
      const colon = part.indexOf(':');
      return { label: part.slice(0, Math.max(colon, 0)).trim(), value: part.slice(colon + 1).trim() };
    });
    const broken = specs.find((spec) => spec.label === '' || spec.value === '');
    if (broken) {
      return `write each specification as "Label: value", like "Weight: 50 kg" (see "${broken.label || broken.value}").`;
    }
    if (specs.length > 30) return 'there are more than 30 specifications.';
    if (specs.some((spec) => spec.label.length > 60 || spec.value.length > 200)) return 'a specification is too long.';
    if (new Set(specs.map((spec) => spec.label.toLowerCase())).size !== specs.length) {
      return 'a specification is written twice.';
    }
    change.specs = specs;
  }
  return null;
}

export interface PhotoTarget {
  skuCodes: string[];
  /** 1 is the main photo. */
  position: number;
}

/**
 * Which products a photo is for, from its file name:
 * `imp-0001.jpg` is that product's main photo, `imp-0001-2.jpg` its second,
 * and `imp-0001+imp-0002.jpg` one photo for both. Null when the name is not a
 * code on sale. The whole name is tried first: codes end in digits too.
 */
export function photoTarget(fileName: string, codes: ReadonlySet<string>): PhotoTarget | null {
  const name = fileName
    .replace(/\.[^.]+$/, '')
    .trim()
    .toLowerCase();
  const parts = (text: string) => {
    const found = [...new Set(text.split(/[+,]/).map((part) => part.trim()))];
    return found.length <= MAX_PRODUCTS_PER_PHOTO && found.every((part) => codes.has(part)) ? found : null;
  };
  const whole = parts(name);
  if (whole) return { skuCodes: whole, position: 1 };

  // "-2", "_2", " 2", and the "(2)" Windows adds to a second file of one name.
  const numbered = /^(.+?)(?:\s*\(([1-9])\)|[\s_-]+([1-9]))$/.exec(name);
  const skuCodes = numbered ? parts(numbered[1] ?? '') : null;
  return skuCodes ? { skuCodes, position: Number(numbered?.[2] ?? numbered?.[3]) } : null;
}

/** The API's limit. */
const MAX_PRODUCTS_PER_PHOTO = 50;
