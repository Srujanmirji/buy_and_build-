import { zProblem } from '@buybuild/contracts/schemas';

/**
 * The server's own words for a failure.
 *
 * Every client in this app used to carry its own copy of this — three
 * identical `problemFrom` helpers and seventeen inline repeats of the same
 * safeParse-and-throw, across fifteen files. They all did the same thing, and
 * a change to how failures are read would have had to be made in all of them.
 *
 * The API answers errors as RFC 9457 problem documents, so `detail` is the
 * sentence written for a person and `title` is the short form. The fallback is
 * for a response that is not one — a proxy's HTML error page, a network
 * failure mid-body.
 */
export function problemMessage(json: unknown, fallback: string): string {
  const parsed = zProblem.safeParse(json);

  return parsed.success ? (parsed.data.detail ?? parsed.data.title) : fallback;
}

/**
 * The same, for a caller that has not read the body yet.
 *
 * Both shapes are real: most clients read the body once and use it for the
 * success path too, and a `Response` body cannot be read twice — so a helper
 * that consumes the response cannot serve them.
 */
export async function problemFrom(response: Response, fallback: string): Promise<Error> {
  return new Error(problemMessage(await response.json().catch(() => null), fallback));
}
