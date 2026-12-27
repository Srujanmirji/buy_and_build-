/**
 * The filters and the order of Material search: how they live in the address
 * (the website's own parameter names, prices in whole rupees) and what they
 * ask the server for (the same, prices in paise).
 */
export type MaterialSort = 'relevance' | 'price_asc' | 'price_desc';

export interface ShelfChoices {
  /** Sub-category and type slugs inside the chosen category. */
  types: string[];
  brands: string[];
  /** Seller ids. */
  sellers: string[];
  inStock: boolean;
  /** Whole rupees with GST, as typed; empty for no bound. */
  minPrice: string;
  maxPrice: string;
  sort: MaterialSort;
}

export const NO_CHOICES: ShelfChoices = {
  types: [],
  brands: [],
  sellers: [],
  inStock: false,
  minPrice: '',
  maxPrice: '',
  sort: 'relevance',
};

export const SORT_LABELS: Record<MaterialSort, string> = {
  relevance: 'Recommended',
  price_asc: 'Price: low to high',
  price_desc: 'Price: high to low',
};

/** The same, on the button beside the result count. */
export const SORT_SHORT: Record<MaterialSort, string> = {
  relevance: 'Recommended',
  price_asc: 'Low to high',
  price_desc: 'High to low',
};

// The server's own shapes and limit (orders.service.ts): it refuses a whole request over one bad entry.
const SLUG = /^[a-z0-9_]{1,40}$/;
const BRAND_SLUG = /^[a-z0-9_]{1,60}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX_LISTED = 50;
const RUPEES = /^\d{1,9}$/;

type Params = Partial<Record<string, string | string[]>>;

const text = (value: string | string[] | undefined) => (typeof value === 'string' ? value : '');
const list = (value: string | string[] | undefined, shape: RegExp) =>
  [...new Set(text(value).split(','))].filter((each) => shape.test(each)).slice(0, MAX_LISTED);
const rupees = (value: string | string[] | undefined) =>
  RUPEES.test(text(value)) ? text(value) : '';

export function choicesFrom(params: Params): ShelfChoices {
  const sort = text(params.sort);
  return {
    types: list(params.subcategory, SLUG),
    brands: list(params.brand, BRAND_SLUG),
    sellers: list(params.seller, UUID),
    inStock: params.inStock === 'true',
    minPrice: rupees(params.minPrice),
    maxPrice: rupees(params.maxPrice),
    sort: sort === 'price_asc' || sort === 'price_desc' ? sort : 'relevance',
  };
}

/** Every parameter, empty ones too: `router.setParams` keeps what it is not told about. */
export function choiceParams(choices: ShelfChoices) {
  return {
    subcategory: choices.types.join(','),
    brand: choices.brands.join(','),
    seller: choices.sellers.join(','),
    inStock: choices.inStock ? 'true' : '',
    minPrice: choices.minPrice,
    maxPrice: choices.maxPrice,
    sort: choices.sort === 'relevance' ? '' : choices.sort,
  };
}

/**
 * Prices, sellers and stock are about who reaches a pincode. Without one the
 * server would answer from the platform's own stock alone, under a screen that
 * shows no price at all, so none of them is sent.
 */
export function atPincode(choices: ShelfChoices, pincode: string | null): ShelfChoices {
  if (pincode !== null) return choices;
  return { ...NO_CHOICES, types: choices.types, brands: choices.brands };
}

/** The query parts the filters add to a catalogue or facets request. */
export function choiceQuery(choices: ShelfChoices): string[] {
  const params = choiceParams(choices);
  const paise = (value: string) => (value === '' ? '' : `${value}00`);
  return Object.entries({
    ...params,
    minPrice: paise(params.minPrice),
    maxPrice: paise(params.maxPrice),
  })
    .filter(([, value]) => value !== '')
    .map(([name, value]) => `${name}=${value}`);
}

/** How many filters narrow the list, for the Filters button. The order is not one. */
export function filterCount({
  types,
  brands,
  sellers,
  inStock,
  minPrice,
  maxPrice,
}: ShelfChoices): number {
  const price = minPrice !== '' || maxPrice !== '' ? 1 : 0;
  return types.length + brands.length + sellers.length + (inStock ? 1 : 0) + price;
}

export const isBackwards = ({ minPrice, maxPrice }: Pick<ShelfChoices, 'minPrice' | 'maxPrice'>) =>
  minPrice !== '' && maxPrice !== '' && Number(minPrice) > Number(maxPrice);

/** "Ordinary Portland Cement (OPC)" is "OPC", "White Cement" is "White": a chip holds one short word. */
export const bagName = (name: string) =>
  /\(([^()]{2,8})\)\s*$/.exec(name)?.[1] ?? name.replace(/ cement$/i, '');

/** The server refuses a whole request over one brand key it does not accept. */
export const sendableBrands = <T extends { slug: string }>(brands: readonly T[]): T[] =>
  brands.filter((brand) => BRAND_SLUG.test(brand.slug));

/** A ticked one the answer left out stays, at no products, so it can be unticked. */
export function withTicked(
  options: readonly { id: string; name: string; count: number }[],
  chosen: readonly string[],
  nameFor: (id: string) => string,
) {
  const left = chosen.filter((id) => !options.some((option) => option.id === id));
  return [...options, ...left.map((id) => ({ id, name: nameFor(id), count: 0 }))];
}

export const productCount = (count: number) =>
  `${count.toLocaleString('en-IN')} ${count === 1 ? 'product' : 'products'}`;

export const toggled = (chosen: readonly string[], slug: string): string[] =>
  chosen.includes(slug) ? chosen.filter((each) => each !== slug) : [...chosen, slug];

/** A sub-category is all of its types, so it and one of them are never ticked together. */
export function toggledType(
  chosen: readonly string[],
  sub: { slug: string; subcategories?: readonly { slug: string }[] },
  slug: string,
): string[] {
  const inside =
    slug === sub.slug ? (sub.subcategories ?? []).map((type) => type.slug) : [sub.slug];
  const kept = chosen.includes(slug) ? chosen : chosen.filter((each) => !inside.includes(each));
  return toggled(kept, slug);
}
