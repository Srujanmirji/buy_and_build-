import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * Sealing for the few values this API keeps that would hurt if leaked: an
 * agent's payout account number, a PAN.
 *
 * AES-256-GCM. A fresh random IV for every value; the 16-byte tag is pinned on
 * the way back, so a value with a truncated tag is refused rather than half
 * checked. The context (for example "agent_application:<user id>") is bound in
 * as additional data, so a sealed value copied onto another row, or into
 * another kind of column, does not open there.
 *
 * Values carry a version, so a key can be rotated: a new key gets "v2:", and
 * rows are re-sealed under it before "v1:" is retired.
 */

const VERSION = 'v1';
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;

/**
 * The key named `name`, or null when it is not configured. Null is not an
 * error: whatever needs it says it is unavailable. A key that is set but wrong
 * is an error, so a typo fails loudly at boot rather than at the first save.
 */
export function readSealKey(env: Record<string, string | undefined>, name: string): Buffer | null {
  const raw = env[name]?.trim();
  if (!raw) return null;

  const key = Buffer.from(raw, 'base64');
  if (key.length !== KEY_BYTES) {
    throw new Error(`${name} must be ${KEY_BYTES} bytes of base64 (openssl rand -base64 32)`);
  }
  return key;
}

export function seal(key: Buffer, context: string, plain: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(context));
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return `${VERSION}:${Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64')}`;
}

/** Throws on anything it cannot authenticate: a changed byte, another key, another context. */
export function unseal(key: Buffer, context: string, sealed: string): string {
  const [version, encoded] = sealed.split(':');
  if (version !== VERSION || !encoded) throw new Error('Unknown seal version');

  const raw = Buffer.from(encoded, 'base64');
  // A short value could carry a truncated tag, which GCM would otherwise accept.
  if (raw.length <= IV_BYTES + TAG_BYTES) throw new Error('Sealed value is too short');
  const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, IV_BYTES), {
    authTagLength: TAG_BYTES,
  });
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return Buffer.concat([
    decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)),
    decipher.final(),
  ]).toString('utf8');
}
