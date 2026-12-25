import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';

import express from 'express';

import { createProjectsRouter } from './projects.routes.js';

/** A list asked for with no limit is a page of 24, never of one. */
async function filtersFor(t: test.TestContext, url: string) {
  let seen: { limit: number; offset: number } | undefined;
  const capture = async (filters: { limit: number; offset: number }) => {
    seen = filters;
    return {};
  };
  const app = express();
  app.use(createProjectsRouter({ search: capture, listBuilders: capture } as never, {} as never));
  const server = app.listen(0);
  t.after(() => server.close());
  await new Promise((resolve) => server.once('listening', resolve));

  await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${url}`);
  return { limit: seen!.limit, offset: seen!.offset };
}

for (const path of ['/search', '/builders']) {
  test(`${path}: an omitted, blank or unusable limit and offset take the defaults`, async (t) => {
    for (const query of ['', '?limit=&offset=', '?limit=%20', '?limit=ten&offset=-1']) {
      assert.deepEqual(await filtersFor(t, `${path}${query}`), { limit: 24, offset: 0 }, query);
    }
  });

  test(`${path}: a given limit is kept within 1 to 60`, async (t) => {
    assert.deepEqual(await filtersFor(t, `${path}?limit=12&offset=24`), { limit: 12, offset: 24 });
    assert.equal((await filtersFor(t, `${path}?limit=0`)).limit, 1);
    assert.equal((await filtersFor(t, `${path}?limit=500`)).limit, 60);
  });
}
