import { zPublicProvider } from '@buybuild/contracts/schemas';
import { problemError } from './problem';

/**
 * The provider listings the signed-in account owns. Two features need it —
 * services, for the listing form and the workspace, and account, for the
 * business dashboard — so it lives here rather than in either of them.
 */
export async function myBusinesses() {
  const response = await fetch('/v1/providers/mine', { credentials: 'include' });
  const json: unknown = await response.json();
  if (!response.ok) throw problemError(response, json, 'Could not load your businesses.');
  return zPublicProvider.array().parse(json);
}
