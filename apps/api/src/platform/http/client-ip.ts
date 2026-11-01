import type { Request } from 'express';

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
