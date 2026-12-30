import type { PushMessage, PushResult, PushTicket } from './push-sender.js';
import {
  MAX_PUSH_ATTEMPTS,
  type ClaimedPush,
  type PushOutcome,
  type PushRepository,
} from './push.repository.js';

/** Rows claimed per batch; a sweep takes batches until the queue is empty. */
const BATCH = 100;
/** So one sweep cannot run forever while rows keep arriving. */
const MAX_BATCHES_PER_SWEEP = 10;
export const SWEEP_EVERY_MS = 15_000;

/** Three tries a minute apart are done well within this; anything older is stuck. */
const LATE_AFTER_SECONDS = 5 * 60;

/** Expo's word for a phone that is gone: delete it, it will never take a push again. */
const DEVICE_GONE = 'DeviceNotRegistered';

interface Logger {
  info: (detail: Record<string, unknown>, message: string) => void;
  warn: (detail: Record<string, unknown>, message: string) => void;
  error: (detail: Record<string, unknown>, message: string) => void;
}

type Send = (messages: PushMessage[]) => Promise<PushResult>;

function message(row: ClaimedPush, token: string): PushMessage {
  return {
    to: token,
    title: row.title,
    body: row.body,
    data: { link: row.link },
    sound: 'default',
    channelId: 'default',
  };
}

/**
 * Sends what the inbox holds as Expo pushes. The sweep is the only sender: a
 * notification is written in its event's transaction, and goes out on the
 * next sweep, at most fifteen seconds later.
 */
export class PushService {
  constructor(
    private readonly repository: Pick<
      PushRepository,
      'expireStale' | 'oldestWaitingSeconds' | 'claim' | 'devicesFor' | 'finish' | 'deleteDevices'
    >,
    private readonly send: Send,
    private readonly logger: Logger,
  ) {}

  async sweep(): Promise<{ expired: number; claimed: number }> {
    const expired = await this.repository.expireStale();
    // Read before sending, so a sweeper that stalled and is catching up still says so.
    const oldestSeconds = await this.repository.oldestWaitingSeconds();
    let claimed = 0;
    for (let batch = 0; batch < MAX_BATCHES_PER_SWEEP; batch += 1) {
      const rows = await this.repository.claim(BATCH);
      claimed += rows.length;
      if (rows.length > 0) await this.deliver(rows);
      if (rows.length < BATCH) break;
    }
    if (expired > 0 || oldestSeconds > LATE_AFTER_SECONDS) {
      this.logger.warn({ expired, oldestSeconds }, 'alerts are not going out in time');
    }
    return { expired, claimed };
  }

  private async deliver(rows: ClaimedPush[]): Promise<void> {
    const phones = await this.repository.devicesFor([...new Set(rows.map((row) => row.userId))]);
    const messages = rows.flatMap((row) =>
      phones
        .filter((phone) => phone.userId === row.userId)
        .map((phone) => ({ row, token: phone.token })),
    );

    const { tickets, failures } =
      messages.length > 0
        ? await this.send(messages.map(({ row, token }) => message(row, token)))
        : { tickets: [], failures: [] };
    // The messages of a failed request are unknown: their rows are tried again.
    for (const failure of failures) this.logger.warn({ err: failure }, 'expo push request failed');

    const gone = new Set<string>();
    const outcomes = new Map<string, (PushTicket | null)[]>();
    messages.forEach(({ row, token }, index) => {
      const ticket = tickets[index] ?? null;
      if (ticket?.status === 'error' && ticket.code === DEVICE_GONE) gone.add(token);
      outcomes.set(row.id, [...(outcomes.get(row.id) ?? []), ticket]);
    });

    // Expo has the pushes now. Every row is finished before anything else can
    // fail, or a row left in `sending` is claimed again and pushed twice.
    for (const row of rows) {
      const status = this.outcome(row, outcomes.get(row.id) ?? []);
      try {
        await this.repository.finish(row.id, row.attempts, status);
      } catch (error: unknown) {
        this.logger.error({ err: error, notificationId: row.id }, 'push outcome not recorded');
      }
    }
    // Dead phones go whatever happened to their rows; one missed now is reported again next time.
    try {
      await this.repository.deleteDevices([...gone]);
    } catch (error: unknown) {
      this.logger.error({ err: error, devices: gone.size }, 'dead push devices not deleted');
    }
  }

  /** One entry per phone: a ticket, or null where its request failed. */
  private outcome(row: ClaimedPush, rowTickets: (PushTicket | null)[]): PushOutcome {
    if (rowTickets.length === 0) return 'no_device';
    if (rowTickets.some((ticket) => ticket?.status === 'ok')) return 'sent';
    const codes = rowTickets.flatMap((ticket) => (ticket?.status === 'error' ? [ticket.code] : []));
    if (codes.length === rowTickets.length && codes.every((code) => code === DEVICE_GONE))
      return 'no_device';

    const other = codes.filter((code) => code !== DEVICE_GONE);
    // InvalidCredentials means the FCM/APNs keys are missing in EAS: worth seeing in the logs.
    if (other.length > 0) {
      this.logger.warn({ notificationId: row.id, codes: [...new Set(other)] }, 'expo push refused');
    }
    return row.attempts >= MAX_PUSH_ATTEMPTS ? 'failed' : 'pending';
  }
}

/**
 * Runs the sweep every fifteen seconds, in production only: a laptop must
 * never push to real phones. A tick while the last sweep still runs is
 * skipped; a sweep that throws is logged and the timer keeps going.
 * `stop()` takes no more sweeps and resolves once the one running ends, so a
 * deploy does not close the pool under it and leave rows in `sending`.
 */
export function startPushSweeper(options: {
  isProduction: boolean;
  sweep: () => Promise<unknown>;
  logger: Pick<Logger, 'error'>;
  every?: (run: () => void, ms: number) => { unref(): unknown };
}): { stop: () => Promise<void> } | null {
  if (!options.isProduction) return null;
  const every = options.every ?? ((run, ms) => setInterval(run, ms));
  let running: Promise<void> | null = null;
  let isStopped = false;
  every(() => {
    if (running || isStopped) return;
    running = options
      .sweep()
      .then(
        () => undefined,
        (error: unknown) => options.logger.error({ err: error }, 'push sweep failed'),
      )
      .finally(() => {
        running = null;
      });
  }, SWEEP_EVERY_MS).unref();
  return {
    stop: async () => {
      isStopped = true;
      await running;
    },
  };
}
