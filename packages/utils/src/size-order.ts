/**
 * Sizes smallest first, whatever unit each is written in: 200 ml, 500 ml, 1 L,
 * 20 L. Sorted as text or by the number alone, 1 L and 20 L come before 200 ml.
 *
 * Only when every value is a size of one kind. Colours, grades and anything
 * mixed or unread are left in the order they came in.
 */
const UNITS: Record<string, { kind: 'volume' | 'weight' | 'length'; scale: number }> = {
  ml: { kind: 'volume', scale: 1 },
  l: { kind: 'volume', scale: 1000 },
  ltr: { kind: 'volume', scale: 1000 },
  litre: { kind: 'volume', scale: 1000 },
  litres: { kind: 'volume', scale: 1000 },
  g: { kind: 'weight', scale: 1 },
  gm: { kind: 'weight', scale: 1 },
  kg: { kind: 'weight', scale: 1000 },
  mm: { kind: 'length', scale: 1 },
  cm: { kind: 'length', scale: 10 },
  m: { kind: 'length', scale: 1000 },
  inch: { kind: 'length', scale: 25.4 },
  ft: { kind: 'length', scale: 304.8 },
};

/** "1 L" is 1000 of volume, "1 1/2 inch" is 38.1 of length; null for anything else. */
function measure(value: string) {
  const match = /^(?:(\d+)[\s-]+)?(\d+(?:\.\d+)?)(?:\/(\d+))?\s*([a-z]+)\b/i.exec(value.trim());
  if (!match) return null;
  const [, whole, number, divisor, unitText] = match;
  // "10 20 mm" is two numbers, not a whole and a fraction.
  if (whole !== undefined && divisor === undefined) return null;
  const unit = UNITS[(unitText ?? '').toLowerCase()];
  if (!unit) return null;
  return { kind: unit.kind, size: (Number(whole ?? 0) + Number(number) / Number(divisor ?? 1)) * unit.scale };
}

export function inSizeOrder(values: readonly string[]): string[] {
  const measured = values.map((value) => ({ value, measure: measure(value) }));
  const kind = measured[0]?.measure?.kind;
  if (kind === undefined || measured.some((each) => each.measure?.kind !== kind)) return [...values];
  return measured.sort((a, b) => (a.measure?.size ?? 0) - (b.measure?.size ?? 0)).map((each) => each.value);
}
