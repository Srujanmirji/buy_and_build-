import type { Request } from 'express';
import { ipKeyGenerator } from 'express-rate-limit';

/**
 * The visitor's address.
 *
 * Railway's edge puts it in X-Real-IP and does not maintain X-Forwarded-For,
 * so Express's own request.ip (with or without `trust proxy`) is an internal
 * proxy address shared by many visitors. Locally there is no edge and the
 * socket address is the visitor.
 */
export function clientIp(request: Request): string {
  return request.get('x-real-ip')?.trim() || request.ip || 'unknown';
}

/**
 * The visitor's address as limits count it. An IPv6 address is folded to its
 * /56, so one household cannot walk its own address block to be counted afresh
 * on every request.
 */
export function clientIpKey(request: Request): string {
  return ipKeyGenerator(clientIp(request));
}
