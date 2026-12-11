/**
 * What the Verified badge on a business means (decision C17).
 *
 * Identity, plus a GSTIN or a trade licence, plus the Council of Architecture
 * number for anyone working as an architect: the `architects` trade, or an
 * expert whose types include Architect. Each check is one our team approved
 * against the file the owner sent.
 *
 * Identity is a PAN card. There is no Aadhaar check, and no Aadhaar image is
 * ever stored (docs/architecture/DECISIONS.md, "No raw Aadhaar storage").
 */
export const CHECK_KINDS = ['identity', 'gstin', 'trade_licence', 'coa'] as const;
export type CheckKind = (typeof CHECK_KINDS)[number];

export const isCheckKind = (value: string): value is CheckKind =>
  (CHECK_KINDS as readonly string[]).includes(value);

const worksAsArchitect = (category: string, expertTypes: readonly string[]) =>
  category === 'architects' || expertTypes.includes('Architect');

/** The checks this business is asked for, in the order an owner sees them. */
export function checksFor(category: string, expertTypes: readonly string[]): CheckKind[] {
  return worksAsArchitect(category, expertTypes)
    ? [...CHECK_KINDS]
    : CHECK_KINDS.filter((kind) => kind !== 'coa');
}

export function isProviderVerified(
  category: string,
  expertTypes: readonly string[],
  approved: Iterable<CheckKind>,
): boolean {
  const has = new Set(approved);
  return (
    has.has('identity') &&
    (has.has('gstin') || has.has('trade_licence')) &&
    (!worksAsArchitect(category, expertTypes) || has.has('coa'))
  );
}

/**
 * A PAN and a GSTIN have fixed shapes. A trade licence or a Council of
 * Architecture number varies by issuer, so it only has to look like one: our
 * team reads it against the file.
 */
const REFERENCE: Record<CheckKind, RegExp> = {
  identity: /^[A-Z]{5}[0-9]{4}[A-Z]$/,
  gstin: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
  trade_licence: /^[A-Z0-9][A-Z0-9/. -]{2,39}$/,
  coa: /^[A-Z0-9][A-Z0-9/. -]{2,39}$/,
};

/** The reference in capitals, or null when it can't be one of this kind. */
export function normalReference(kind: CheckKind, raw: string): string | null {
  const value = raw.trim().toUpperCase();
  return REFERENCE[kind].test(value) ? value : null;
}
