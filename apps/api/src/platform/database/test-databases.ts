import { afterEach } from 'node:test';

import type { PGlite } from '@electric-sql/pglite';

/**
 * For a test file that builds its own in-memory Postgres for each test: call it once at
 * the top of the file, and pass every database through the function it returns.
 *
 *   const track = closeAfterEach();
 *   const pg = track(new PGlite({ extensions: { pg_trgm } }));
 *
 * Each database is closed when its test ends. Left open, every one keeps its engine until
 * the process exits: a 16-test file took 19.5 s and a 2.4 GB peak instead of 9.1 s and
 * 1.55 GB, and CI has died with a V8 fatal error in a file that did this.
 *
 * Not for a database shared by every test in the file: that one is closed once, with `after`.
 */
export function closeAfterEach() {
  const opened: PGlite[] = [];

  afterEach(async () => {
    await Promise.all(opened.splice(0).map((database) => database.close()));
  });

  return <Database extends PGlite>(database: Database): Database => {
    opened.push(database);
    return database;
  };
}
