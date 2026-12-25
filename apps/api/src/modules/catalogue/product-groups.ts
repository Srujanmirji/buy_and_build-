import { BadRequestError } from '../../platform/http/app-error.js';
import { assertCleanText } from '../../platform/content/word-filter.js';

/**
 * A product with options as the admin sends it, checked before anything is
 * written: the option names, and a value for every name on every option, with
 * no two options the same combination. The limits match
 * SaveProductGroupRequest in openapi.yaml.
 */
const MAX_OPTION_NAMES = 3;
const MAX_OPTIONS = 200;
const MAX_NAME = 40;
const MAX_VALUE = 60;

const tidy = (value: unknown) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '');

export function parseOptionNames(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    throw new BadRequestError('INVALID_OPTION_NAMES', 'Name the options, like Diameter or Grade.');
  }
  const names = raw.map(tidy).filter((name) => name !== '');
  if (names.length === 0 || names.length > MAX_OPTION_NAMES) {
    throw new BadRequestError('INVALID_OPTION_NAMES', `Between 1 and ${MAX_OPTION_NAMES} options, like Diameter and Grade.`);
  }
  if (names.some((name) => name.length > MAX_NAME)) {
    throw new BadRequestError('INVALID_OPTION_NAMES', `Keep each option name under ${MAX_NAME} characters.`);
  }
  if (new Set(names.map((name) => name.toLowerCase())).size !== names.length) {
    throw new BadRequestError('INVALID_OPTION_NAMES', 'Each option name can appear only once.');
  }
  assertCleanText({ optionNames: names.join(', ') });
  return names;
}

/** Every option, with a value for each name in order and nothing else. */
export function parseOptions(raw: unknown, optionNames: string[]) {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new BadRequestError('NO_OPTIONS', 'Add at least one product as an option.');
  }
  if (raw.length > MAX_OPTIONS) {
    throw new BadRequestError('TOO_MANY_OPTIONS', `Up to ${MAX_OPTIONS} options per product.`);
  }

  const seenSkus = new Set<string>();
  const seenCombinations = new Set<string>();
  return raw.map((entry) => {
    const row = (entry ?? {}) as Record<string, unknown>;
    const skuId = typeof row.skuId === 'string' ? row.skuId : '';
    if (!/^[0-9a-f-]{36}$/i.test(skuId)) {
      throw new BadRequestError('SKU_NOT_FOUND', 'One of the options is not a product in the catalogue.');
    }
    if (seenSkus.has(skuId)) {
      throw new BadRequestError('DUPLICATE_OPTION', 'The same product is listed twice.');
    }
    seenSkus.add(skuId);

    const given = (row.values ?? {}) as Record<string, unknown>;
    const values: Record<string, string> = {};
    for (const name of optionNames) {
      const value = tidy(given[name]);
      if (value === '') {
        throw new BadRequestError('MISSING_OPTION_VALUE', `Every option needs a ${name}.`);
      }
      if (value.length > MAX_VALUE) {
        throw new BadRequestError('OPTION_VALUE_TOO_LONG', `Keep each value under ${MAX_VALUE} characters.`);
      }
      values[name] = value;
    }

    const combination = optionNames.map((name) => values[name]?.toLowerCase()).join('\u0000');
    if (seenCombinations.has(combination)) {
      throw new BadRequestError(
        'DUPLICATE_OPTION',
        `Two options are both ${optionNames.map((name) => values[name]).join(' / ')}.`,
      );
    }
    seenCombinations.add(combination);
    assertCleanText({ optionValues: Object.values(values).join(', ') });
    return { skuId, values };
  });
}
