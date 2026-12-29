import { timed } from '../../platform/observability/outbound.js';

/**
 * Expo's push endpoint, as a plain POST. No SDK: it would be a dependency for
 * one request.
 */
export const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

/** Expo's own limit per request. */
export const MAX_MESSAGES_PER_REQUEST = 100;
const TIMEOUT_MS = 10_000;

/**
 * Exactly what goes to Expo, nothing more. Without `sound`, iOS shows the push
 * silently; `channelId` must match the Android channel the app creates.
 */
export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data: { link: string | null };
  sound: 'default';
  channelId: 'default';
}

/** Expo's answer for one message: accepted, or why not (`details.error` is the code). */
export type PushTicket = { status: 'ok' } | { status: 'error'; code: string };

/**
 * One ticket per message, in order; null where the request carrying that
 * message failed, so nothing is known about it. `failures` says why, without
 * tokens.
 */
export interface PushResult {
  tickets: (PushTicket | null)[];
  failures: string[];
}

function toTicket(raw: unknown): PushTicket {
  if (typeof raw !== 'object' || raw === null)
    throw new Error('Expo returned a ticket it could not read.');
  const ticket = raw as { status?: unknown; details?: { error?: unknown } };
  if (ticket.status === 'ok') return { status: 'ok' };
  if (ticket.status !== 'error') throw new Error('Expo returned a ticket it could not read.');
  const code = typeof ticket.details?.error === 'string' ? ticket.details.error : 'Unknown';
  return { status: 'error', code };
}

interface RequestError {
  code?: unknown;
  details?: unknown;
}

/**
 * Expo refuses a whole request whose tokens belong to more than one Expo
 * project, naming each project's tokens. Groups the messages that way, by
 * position; null when the answer can't be split.
 */
function byProject(messages: PushMessage[], errors: RequestError[]): number[][] | null {
  const mixed = errors.find((error) => error.code === 'PUSH_TOO_MANY_EXPERIENCE_IDS');
  if (!mixed || typeof mixed.details !== 'object' || mixed.details === null) return null;
  const projectOf = new Map<string, string>();
  for (const [project, tokens] of Object.entries(mixed.details)) {
    if (!Array.isArray(tokens)) continue;
    for (const token of tokens) if (typeof token === 'string') projectOf.set(token, project);
  }
  const groups = new Map<string, number[]>();
  messages.forEach((message, index) => {
    const project = projectOf.get(message.to) ?? '';
    groups.set(project, [...(groups.get(project) ?? []), index]);
  });
  return groups.size > 1 ? [...groups.values()] : null;
}

async function readErrors(response: Response): Promise<RequestError[]> {
  try {
    const json = (await response.json()) as { errors?: unknown };
    return Array.isArray(json.errors) ? (json.errors as RequestError[]) : [];
  } catch {
    return [];
  }
}

async function sendBatch(messages: PushMessage[], fetchImpl: typeof fetch): Promise<PushTicket[]> {
  const response = await timed('expo', () =>
    fetchImpl(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'accept-encoding': 'gzip, deflate',
        'content-type': 'application/json',
      },
      body: JSON.stringify(messages),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }),
  );
  if (!response.ok) {
    const errors = await readErrors(response);
    const groups = byProject(messages, errors);
    if (groups) {
      // Each project's tokens on their own, so one stray token can't sink the rest.
      const tickets: PushTicket[] = [];
      for (const group of groups) {
        const answered = await sendBatch(
          group.map((index) => messages[index]!),
          fetchImpl,
        );
        group.forEach((index, at) => (tickets[index] = answered[at]!));
      }
      return tickets;
    }
    // Codes only: some errors' details list tokens.
    const codes = errors
      .map((error) => (typeof error.code === 'string' ? error.code : '?'))
      .join(', ');
    throw new Error(`Expo answered ${response.status}${codes ? ` (${codes})` : ''}.`);
  }

  const json = (await response.json()) as { data?: unknown };
  if (!Array.isArray(json.data) || json.data.length !== messages.length) {
    throw new Error('Expo returned the wrong number of tickets.');
  }
  return json.data.map(toTicket);
}

/**
 * Sends the messages in requests of at most 100. A request that fails, times
 * out or answers something unreadable leaves its own messages unknown (null);
 * the others keep the tickets Expo gave them, so a push already accepted is
 * not sent again.
 */
export async function sendPushes(
  messages: PushMessage[],
  fetchImpl: typeof fetch = fetch,
): Promise<PushResult> {
  const tickets: (PushTicket | null)[] = [];
  const failures: string[] = [];
  for (let start = 0; start < messages.length; start += MAX_MESSAGES_PER_REQUEST) {
    const batch = messages.slice(start, start + MAX_MESSAGES_PER_REQUEST);
    try {
      tickets.push(...(await sendBatch(batch, fetchImpl)));
    } catch (error: unknown) {
      failures.push(error instanceof Error ? error.message : 'Expo push request failed.');
      tickets.push(...batch.map(() => null));
    }
  }
  return { tickets, failures };
}
