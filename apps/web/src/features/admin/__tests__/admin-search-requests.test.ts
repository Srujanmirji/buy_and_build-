import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../shared/api/api-origin');

import { apiFetch } from '../../../shared/api/api-origin';
import {
  fetchAdminListings,
  fetchAdminMemberships,
  fetchAdminUsers,
  fetchAuditLog,
} from '../admin.api';

/** The address and init of the one request the call makes. */
async function sent(call: () => Promise<unknown>) {
  await call().catch(() => undefined);
  const [address, init] = vi.mocked(apiFetch).mock.lastCall!;
  return { address, method: init?.method ?? 'GET', body: init?.body };
}

describe('staff search requests', () => {
  beforeEach(() => {
    vi.mocked(apiFetch)
      .mockReset()
      .mockImplementation(async () => Response.json([]));
  });

  it.each([
    ['users', () => fetchAdminUsers({ q: '9845012345' }), '/v1/admin/users', { q: '9845012345' }],
    [
      'listings',
      () => fetchAdminListings({ q: '9845012345', offset: 0 }),
      '/v1/admin/listings',
      { q: '9845012345', offset: '0' },
    ],
    [
      'memberships',
      () => fetchAdminMemberships({ q: '9845012345', plan: '' }),
      '/v1/admin/memberships',
      { q: '9845012345' },
    ],
    [
      'audit log',
      () => fetchAuditLog({ actor: '9845012345' }),
      '/v1/admin/audit-log',
      { actor: '9845012345' },
    ],
  ])('sends typed text for %s in the body', async (_name, call, path, body) => {
    const request = await sent(call);

    expect(request.address).toBe(`${path}/search`);
    expect(request.method).toBe('POST');
    expect(JSON.parse(String(request.body))).toEqual(body);
  });

  it('reads a list nobody typed into with an ordinary GET', async () => {
    expect(await sent(() => fetchAdminUsers({ q: '', role: 'staff' }))).toEqual({
      address: '/v1/admin/users?role=staff',
      method: 'GET',
      body: undefined,
    });
  });
});
