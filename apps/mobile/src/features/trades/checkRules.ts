import type {
  ProviderCheckKind,
  ProviderVerificationCheck,
  ProviderVerificationChecks,
} from '@buybuild/contracts/types';

/**
 * "Get your papers checked", by the website's rules and in its words (`VerificationChecks`).
 * The server works the badge out; nothing here decides it.
 */

export const CHECK_TEXT: Record<
  ProviderCheckKind,
  { name: string; reference: string; send: string }
> = {
  identity: { name: 'PAN card', reference: 'PAN number', send: 'Send PAN card' },
  gstin: { name: 'GSTIN', reference: 'GSTIN', send: 'Send GSTIN' },
  trade_licence: { name: 'Trade licence', reference: 'Licence number', send: 'Send trade licence' },
  coa: {
    name: 'Council of Architecture registration',
    reference: 'CoA registration number',
    send: 'Send CoA registration',
  },
};

export const CHECK_STATUS: Record<ProviderVerificationCheck['status'] | 'none', string> = {
  none: 'Not sent',
  pending: 'With our team',
  approved: 'Approved',
  rejected: 'Needs a new file',
};

/**
 * Headers carry Latin-1 only, and every number asked for is letters and digits.
 * A dash pasted from a PDF is made plain; anything else is refused here.
 */
const DASHES = /[\u2010-\u2015\u2212]/g;
const PLAIN_REFERENCE = /^[A-Za-z0-9][A-Za-z0-9/. -]*$/;
const PAN = /^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/;

export function readReference(
  kind: ProviderCheckKind,
  typed: string,
): { ok: true; value: string } | { ok: false; error: string } {
  const value = typed.trim().replace(DASHES, '-');
  if (kind === 'identity' && !PAN.test(value))
    return { ok: false, error: 'Type your 10-character PAN in full, like ABCDE1234F.' };
  if (!PLAIN_REFERENCE.test(value))
    return {
      ok: false,
      error: 'Use English letters and numbers, with spaces, / . or - between them.',
    };
  return { ok: true, value };
}

/** The name is URI-encoded, since headers carry Latin-1 only. */
export const checkHeaders = (reference: string, fileName: string): Record<string, string> => ({
  'X-Reference': reference,
  'X-File-Name': encodeURIComponent(fileName),
});

/** A PAN is never shown in full, whatever came back. */
export const referenceShown = (check: ProviderVerificationCheck): string =>
  check.kind === 'identity' ? `PAN ending ${check.reference.slice(-4)}` : check.reference;

const sent = ({ checks }: ProviderVerificationChecks, kind: ProviderCheckKind) =>
  checks.find((check) => check.kind === kind);

/** A GSTIN or a trade licence: one that is with the team or approved is enough. */
function isMissing(summary: ProviderVerificationChecks, kind: ProviderCheckKind): boolean {
  if (sent(summary, kind)) return false;
  if (kind !== 'gstin' && kind !== 'trade_licence') return true;
  const other = sent(summary, kind === 'gstin' ? 'trade_licence' : 'gstin');
  return !other || other.status === 'rejected';
}

function rank(summary: ProviderVerificationChecks, kind: ProviderCheckKind): number {
  if (sent(summary, kind)?.status === 'rejected') return 0;
  return isMissing(summary, kind) ? 1 : 2;
}

/** What was sent back first, then what is still missing; the server's order within each. */
export const orderedKinds = (summary: ProviderVerificationChecks): ProviderCheckKind[] =>
  [...summary.kinds].sort((a, b) => rank(summary, a) - rank(summary, b));

/** The check whose form is open before anyone chooses, or null when nothing is owed. */
export function leadKind(summary: ProviderVerificationChecks): ProviderCheckKind | null {
  const [first] = orderedKinds(summary);
  return first !== undefined && rank(summary, first) < 2 ? first : null;
}

/** "your PAN card and your GSTIN or trade licence", for the rule the badge follows. */
export function badgeRule(kinds: readonly ProviderCheckKind[]): string {
  const parts = ['your PAN card', 'your GSTIN or trade licence'];
  if (kinds.includes('coa')) parts.push('your Council of Architecture registration');
  return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}
