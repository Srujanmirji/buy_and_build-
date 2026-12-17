/**
 * Products that look like sizes or grades of one product, worked out from
 * their names: "Panther 10mm", "Panther 12mm" and "Panther 16mm" are one
 * Panther TMT with a Diameter of 10, 12 or 16 mm.
 *
 * Only a suggestion. The team approves, changes or dismisses each one in the
 * admin's Product options tab; nothing here touches a product. So the rules
 * stay cautious: a group needs two or more products of one brand, category
 * and unit whose names match once their sizes and grades are taken out, and
 * every product in it has to differ from the others. Anything unclear ("JSW
 * NeoSteel 1" to "15", numbers with no unit) is left for the team to group
 * by hand.
 */
export interface CatalogueProduct {
  id: string;
  skuCode: string;
  name: string;
  /** The brand's slug: products group within one brand. */
  brand: string;
  /** The brand as people write it, for the suggested name. The slug when left out. */
  brandName?: string;
  category: string;
  unit: string;
  specification: string;
}

export interface SuggestedOption {
  skuId: string;
  skuCode: string;
  productName: string;
  values: Record<string, string>;
}

export interface GroupSuggestion {
  name: string;
  brand: string;
  category: string;
  optionNames: string[];
  options: SuggestedOption[];
}

type Kind = 'Grade' | 'Size' | 'Pack' | 'Length';

interface Token {
  kind: Kind;
  value: string;
  /** Where it sits in the name, to take it out of the name. */
  text: string;
}

const number = (raw: string) => String(Number(raw));

/** Each pattern finds one kind of option in a name, and how to write its value. */
const PATTERNS: { kind: Kind; pattern: RegExp; value: (match: RegExpExecArray) => string }[] = [
  { kind: 'Grade', pattern: /\bFe[\s-]?(\d{3})(D)?\b/i, value: (m) => `Fe ${m[1]}${(m[2] ?? '').toUpperCase()}` },
  { kind: 'Grade', pattern: /\b(OPC|PPC|PSC)(?:\s?(33|43|53))?\b/i, value: (m) => [m[1]!.toUpperCase(), m[2]].filter(Boolean).join(' ') },
  { kind: 'Grade', pattern: /\bM(\d{2})\b/, value: (m) => `M${m[1]}` },
  { kind: 'Size', pattern: /(\d+(?:\.\d+)?)\s?sq\.?\s?mm\b/i, value: (m) => `${number(m[1]!)} sq mm` },
  { kind: 'Size', pattern: /(\d+(?:\.\d+)?)[\s-]?(mm|cm)\b/i, value: (m) => `${number(m[1]!)} ${m[2]!.toLowerCase()}` },
  { kind: 'Size', pattern: /(\d+(?:\.\d+)?)[\s-]?(?:inch|in)\b/i, value: (m) => `${number(m[1]!)} inch` },
  // Grams spelt out only: "18G" on binding wire is its gauge, not its weight.
  { kind: 'Pack', pattern: /(\d+(?:\.\d+)?)\s?(kg|gms?|grams?)\b/i, value: (m) => `${number(m[1]!)} ${/^kg$/i.test(m[2]!) ? 'kg' : 'g'}` },
  { kind: 'Pack', pattern: /(\d+(?:\.\d+)?)\s?(l|ltr|litre|liter|ml)\b/i, value: (m) => `${number(m[1]!)} ${/^ml$/i.test(m[2]!) ? 'ml' : 'L'}` },
  { kind: 'Length', pattern: /(\d+(?:\.\d+)?)\s?(m|mtr|meter|metre|ft)\b/i, value: (m) => `${number(m[1]!)} ${/^ft$/i.test(m[2]!) ? 'ft' : 'm'}` },
];

/** The options a name carries, one of each kind at most: two sizes in one name is not a size. */
function tokensOf(product: CatalogueProduct): Token[] {
  const tokens: Token[] = [];
  let rest = product.name;
  for (const { kind, pattern, value } of PATTERNS) {
    if (tokens.some((token) => token.kind === kind)) continue;
    const match = pattern.exec(rest);
    if (!match) continue;
    tokens.push({ kind, value: value(match), text: match[0] });
    rest = rest.replace(match[0], ' ');
  }

  // "Panther 12" or "CPVC 1.25": a bare number at the end, with its unit
  // only in the specification ("12mm", "1.25in"). Read as that.
  const bare = /\s(\d+(?:\.\d+)?)$/.exec(rest.trim());
  if (bare && tokens.length === 0) {
    const fromSpec = tokensOf({ ...product, name: product.specification.trim(), specification: '' });
    const [spec] = fromSpec;
    if (fromSpec.length === 1 && spec && Number(spec.value.split(' ')[0]) === Number(bare[1])) {
      tokens.push({ kind: spec.kind, value: spec.value, text: bare[1]! });
    }
  }
  return tokens;
}

function withoutTokens(name: string, tokens: Token[]): string {
  let rest = name;
  for (const token of tokens) rest = rest.replace(token.text, ' ');
  return rest
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[\s,·-]+$/g, '')
    .replace(/^[\s,·-]+/g, '')
    .trim();
}

const key = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** "Size" on steel bars is what the trade calls their diameter. */
function optionName(kind: Kind, category: string): string {
  if (kind === 'Size' && category === 'steel') return 'Diameter';
  return kind;
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** By the number first, so 1.25 inch comes before 1.5 inch, then as text. */
function compareValues(a: string, b: string): number {
  const difference = parseFloat(a) - parseFloat(b);
  if (!Number.isNaN(difference) && difference !== 0) return difference;
  return collator.compare(a, b);
}

/**
 * What the team sees as the product's name: the part before " — " in an
 * imported name that repeats itself, and the brand in front when the name
 * does not say it ("CPVC" from Ashirvad is "Ashirvad CPVC").
 */
function displayName(name: string, brand: string): string {
  const own = name.split(' — ')[0]!.trim();
  const brandWords = key(brand).split(' ').filter((word) => word.length > 2 && word !== 'unbranded');
  const named = key(own).split(' ');
  if (brandWords.length === 0 || brandWords.some((word) => named.includes(word))) return own;
  return `${brand} ${own}`;
}

export function suggestGroups(products: CatalogueProduct[]): GroupSuggestion[] {
  const candidates = new Map<string, { product: CatalogueProduct; tokens: Token[] }[]>();
  for (const product of products) {
    const tokens = tokensOf(product);
    if (tokens.length === 0) continue;
    const base = key(withoutTokens(product.name, tokens));
    if (base === '') continue;
    const groupKey = [product.brand, product.category, key(product.unit), base].join('|');
    const list = candidates.get(groupKey) ?? [];
    list.push({ product, tokens });
    candidates.set(groupKey, list);
  }

  const suggestions: GroupSuggestion[] = [];
  for (const members of candidates.values()) {
    if (members.length < 2) continue;

    // Options are the kinds that differ between them; one the same throughout
    // ("Fe 500D" on every bar) stays part of the product's name.
    const kinds = [...new Set(members.flatMap((member) => member.tokens.map((token) => token.kind)))];
    const varying = kinds.filter(
      (kind) => new Set(members.map((member) => member.tokens.find((token) => token.kind === kind)?.value ?? '')).size > 1,
    );
    if (varying.length === 0 || varying.length > 3) continue;
    // Every product must say every option: a bar with no size cannot be picked.
    const complete = members.every((member) => varying.every((kind) => member.tokens.some((token) => token.kind === kind)));
    if (!complete) continue;

    const first = members[0]!;
    const optionNames = varying.map((kind) => optionName(kind, first.product.category));
    const options = members.map(({ product, tokens }) => ({
      skuId: product.id,
      skuCode: product.skuCode,
      productName: product.name,
      values: Object.fromEntries(
        varying.map((kind, index) => [optionNames[index]!, tokens.find((token) => token.kind === kind)!.value]),
      ),
    }));
    // Two products with the same size and grade are two products, not options.
    const combinations = new Set(options.map((option) => key(JSON.stringify(Object.values(option.values)))));
    if (combinations.size !== options.length) continue;

    options.sort((a, b) => {
      for (const name of optionNames) {
        const order = compareValues(a.values[name]!, b.values[name]!);
        if (order !== 0) return order;
      }
      return 0;
    });

    suggestions.push({
      name: displayName(
        withoutTokens(first.product.name, first.tokens.filter((token) => varying.includes(token.kind))),
        first.product.brandName ?? first.product.brand,
      ),
      brand: first.product.brand,
      category: first.product.category,
      optionNames,
      options,
    });
  }

  return suggestions.sort((a, b) => collator.compare(`${a.category} ${a.name}`, `${b.category} ${b.name}`));
}
