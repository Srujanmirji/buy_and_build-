import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { load } from 'js-yaml';

import { decide } from './roll-back.mjs';

const SCRIPT = fileURLToPath(new URL('./roll-back.mjs', import.meta.url));
const TOKEN = 'stand-in-token-0000';
const BAD = 'b'.repeat(40);
const GOOD = 'a'.repeat(40);
const OLDER = 'c'.repeat(40);
const API = { id: 'api-id', name: 'buy_and_build-' };
const WEB = { id: 'web-id', name: 'web' };

const deployment = (service, status, commitHash) => ({
  service,
  status,
  meta: commitHash ? { commitHash } : {},
});
const unchanged = () => false;
const back = (service, to = GOOD) => ({ service, action: 'roll-back', to });

/** Newest first, as Railway lists them: each service's failed commit live over a good one. */
const bothBad = [
  deployment(WEB, 'SUCCESS', BAD),
  deployment(API, 'SUCCESS', BAD),
  deployment(WEB, 'REMOVED', GOOD),
  deployment(API, 'REMOVED', GOOD),
  deployment({ id: 'db-id', name: 'Postgres' }, 'SUCCESS'),
];

test('both services go back, and the database is never touched', () => {
  assert.deepEqual(decide(bothBad, BAD, unchanged), [back(WEB), back(API)]);
});

test('a service the commit did not change is left alone', () => {
  const list = [
    deployment(WEB, 'SKIPPED', BAD),
    deployment(API, 'CRASHED', BAD),
    deployment(WEB, 'SUCCESS', GOOD),
    deployment(API, 'REMOVED', GOOD),
  ];

  assert.deepEqual(decide(list, BAD, unchanged), [{ service: WEB, action: 'leave' }, back(API)]);
});

test('a service with a newer version already on its way is left alone', () => {
  const list = [deployment(API, 'BUILDING', GOOD), ...bothBad];

  assert.deepEqual(decide(list, BAD, unchanged), [{ service: API, action: 'leave' }, back(WEB)]);
});

test('a service still deploying the failed commit is waited for', () => {
  const list = [deployment(API, 'DEPLOYING', BAD), deployment(API, 'SUCCESS', GOOD)];

  assert.deepEqual(decide(list, BAD, unchanged), [{ service: API, action: 'wait' }]);
});

test('changed migrations hold every service back', () => {
  const list = [
    deployment(WEB, 'SUCCESS', BAD),
    deployment(API, 'SUCCESS', BAD),
    deployment(WEB, 'REMOVED', GOOD),
    deployment(API, 'REMOVED', OLDER),
  ];
  const changed = (good, bad) => good === OLDER && bad === BAD;

  const plans = decide(list, BAD, changed);
  assert.deepEqual(
    plans.map(({ service, action, to }) => ({ service, action, to })),
    [
      { service: WEB, action: 'held', to: GOOD },
      { service: API, action: 'held', to: OLDER },
    ],
  );
  assert.ok(plans.every(({ why }) => /migrations changed/.test(why)));
});

test('one service that cannot go back holds the other', () => {
  const list = bothBad.filter(({ service, status }) => !(service === WEB && status === 'REMOVED'));

  const [web, api] = decide(list, BAD, unchanged);
  assert.equal(web.action, 'none');
  assert.equal(api.action, 'held');
  assert.match(api.why, /two have to match/);
});

test('a service whose newest version names no commit is left alone, and reported', () => {
  const list = [deployment(API, 'SUCCESS'), ...bothBad];

  assert.deepEqual(decide(list, BAD, unchanged), [{ service: API, action: 'leave' }, back(WEB)]);
});

test('a service with no earlier version that was live says so', () => {
  const list = [
    deployment(API, 'SUCCESS', BAD),
    deployment(API, 'FAILED', GOOD),
    deployment(API, 'CRASHED', OLDER),
  ];

  assert.deepEqual(decide(list, BAD, unchanged), [{ service: API, action: 'none' }]);
});

test('a redeploy of the failed commit is passed over', () => {
  const list = [
    deployment(API, 'SUCCESS', BAD),
    deployment(API, 'REMOVED', BAD),
    deployment(API, 'REMOVED', GOOD),
  ];

  assert.deepEqual(decide(list, BAD, unchanged), [back(API)]);
});

/** A checkout of two releases; `migration` makes the second one change the database. */
function checkout(t, { migration = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'roll-back-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=t',
        '-c',
        'user.email=t@example.com',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      { cwd: dir, encoding: 'utf8' },
    ).trim();
  const commit = (file) => {
    mkdirSync(join(dir, file, '..'), { recursive: true });
    writeFileSync(join(dir, file), file);
    git('add', '.');
    git('commit', '-qm', file);
    return git('rev-parse', 'HEAD');
  };
  git('init', '-q');
  git('remote', 'add', 'origin', dir);
  const good = commit('one.txt');
  const bad = commit(migration ? 'apps/api/db/migrations/0001.sql' : 'two.txt');
  const aside = git('commit-tree', `${good}^{tree}`, '-p', good, '-m', 'aside');
  return { dir, good, bad, aside, merge: () => commit('three.txt') };
}

/** Stands in for Railway and runs the script against it. */
async function run(
  t,
  repo,
  { errors, token = TOKEN, failed = repo.bad, healthy = false, scheme = 'http://', onCheck } = {},
) {
  const requests = [];
  const list = [
    deployment(WEB, 'SUCCESS', repo.bad),
    deployment(API, 'SUCCESS', repo.bad),
    deployment(WEB, 'REMOVED', repo.good),
    deployment(API, 'REMOVED', repo.good),
  ];
  const server = createServer((request, response) => {
    if (request.method === 'GET') {
      // The site itself: as in a real outage of the API, its home page still answers.
      onCheck?.();
      response.statusCode = healthy || request.url === '/' ? 200 : 503;
      response.end('{"areas":["Vidyanagar"]}');
      return;
    }
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      const { query, variables } = JSON.parse(body);
      requests.push({ token: request.headers['project-access-token'], query, variables });
      let data = { serviceInstanceDeployV2: 'new-id' };
      if (query.includes('projectToken')) {
        data = { projectToken: { projectId: 'p', environmentId: 'e' } };
      } else if (query.includes('deployments(')) {
        data = { deployments: { edges: list.map((node) => ({ node })) } };
      }
      const refused = errors && query.includes(errors);
      response.end(
        JSON.stringify(refused ? { errors: [{ message: `Not Authorized ${token}` }] } : { data }),
      );
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());

  const host = `127.0.0.1:${server.address().port}`;
  const child = spawn(process.execPath, [SCRIPT], {
    cwd: repo.dir,
    env: {
      PATH: process.env.PATH,
      FAILED_SHA: failed,
      RAILWAY_ROLLBACK_TOKEN: token,
      RAILWAY_API_URL: `http://${host}`,
      API_URL: `${scheme}${host}`,
      WEB_URL: `${scheme}${host}`,
    },
  });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => (stdout += chunk));
  child.stderr.on('data', (chunk) => (stderr += chunk));
  const status = await new Promise((resolve) => child.on('close', resolve));
  assert.ok(!`${stdout}${stderr}`.includes(TOKEN), 'the token must never be printed');
  const deploys = requests.filter(({ query }) => query.includes('serviceInstanceDeployV2'));
  return { status, stdout, stderr, requests, deploys };
}

test('each service is deployed again at its last good commit, with the project token', async (t) => {
  const repo = checkout(t);
  const { status, stdout, requests, deploys } = await run(t, repo);

  assert.equal(status, 0, stdout);
  assert.ok(requests.every((request) => request.token === TOKEN));
  assert.deepEqual(requests[1].variables, { projectId: 'p', environmentId: 'e' });
  assert.deepEqual(
    deploys.map(({ variables }) => variables),
    [WEB, API].map(({ id }) => ({ serviceId: id, environmentId: 'e', commitSha: repo.good })),
  );
  assert.match(stdout, new RegExp(`Rolled web back to commit ${repo.good}`));
  assert.match(stdout, new RegExp(`Rolled buy_and_build- back to commit ${repo.good}`));
  assert.match(stdout, /revert the change on main/);
});

test('a site that answers again by then is not rolled back', async (t) => {
  const { status, stdout, deploys } = await run(t, checkout(t), { healthy: true });

  assert.equal(status, 0);
  assert.equal(deploys.length, 0);
  assert.match(stdout, /passed the same checks a moment later/);
});

test('a token pasted with a line break is refused without being quoted', async (t) => {
  const { status, stdout, stderr, requests } = await run(t, checkout(t), {
    token: 'first-half\nsecond-half\n',
  });

  assert.equal(status, 1);
  assert.equal(requests.length, 0);
  assert.match(stdout, /not one line of plain characters/);
  assert.doesNotMatch(`${stdout}${stderr}`, /first-half|second-half/);
});

test('an "errors" answer to a question fails the run and deploys nothing', async (t) => {
  const { status, stdout, deploys } = await run(t, checkout(t), { errors: 'deployments(' });

  assert.equal(status, 1);
  assert.equal(deploys.length, 0);
  assert.match(stdout, /Not rolled back: Railway answered: Not Authorized/);
});

test('a refused first deploy fails the run and leaves both services as they are', async (t) => {
  const { status, stdout, deploys } = await run(t, checkout(t), {
    errors: 'serviceInstanceDeployV2',
  });

  assert.equal(status, 1);
  assert.equal(deploys.length, 1);
  assert.match(stdout, /Could not roll back web: Railway answered/);
  assert.doesNotMatch(stdout, /revert the change/);
});

test('a merge that lands while it waits stops it', async (t) => {
  const repo = checkout(t);
  let isMerged = false;
  const { status, stdout, deploys } = await run(t, repo, {
    onCheck: () => {
      if (!isMerged) repo.merge();
      isMerged = true;
    },
  });

  assert.equal(status, 0);
  assert.equal(deploys.length, 0);
  assert.match(stdout, /no longer the newest on main/);
});

test('a site address without https:// is reported, not taken for a site that is down', async (t) => {
  const { status, stdout, requests } = await run(t, checkout(t), { healthy: true, scheme: '' });

  assert.equal(status, 1);
  assert.equal(requests.length, 0);
  assert.match(stdout, /have to start with https/);
});

test('changed migrations stop the run, and say why', async (t) => {
  const { status, stdout, deploys } = await run(t, checkout(t, { migration: true }));

  assert.equal(status, 1);
  assert.equal(deploys.length, 0);
  assert.match(stdout, /Did not roll back web .*database migrations changed/);
});

test('a version that never led to the failed one is not put back', async (t) => {
  const repo = checkout(t);
  const { status, stdout, deploys } = await run(t, { ...repo, good: repo.aside });

  assert.equal(status, 1);
  assert.equal(deploys.length, 0);
  assert.match(stdout, /is not earlier than/);
});

test('without a token it is switched off and asks Railway nothing', async (t) => {
  const { status, stdout, requests } = await run(t, checkout(t), { token: '' });

  assert.equal(status, 0);
  assert.equal(requests.length, 0);
  assert.match(stdout, /switched off/);
});

test('a commit main has moved past is not rolled back', async (t) => {
  const repo = checkout(t);
  const { status, stdout, requests } = await run(t, repo, { failed: repo.good });

  assert.equal(status, 0);
  assert.equal(requests.length, 0);
  assert.match(stdout, /no longer the newest on main/);
});

const smokeText = readFileSync(new URL('../.github/workflows/smoke.yml', import.meta.url), 'utf8');
const smoke = load(smokeText);
const steps = smoke.jobs.smoke.steps;
const rollBack = steps.find((step) => step.run?.includes('scripts/roll-back.mjs'));
const alarm = steps.find((step) => step.run?.includes('scripts/open-issue.sh'));

test('only the roll-back step is given the token', () => {
  assert.equal(smokeText.match(/secrets\./g).length, 1);
  assert.equal(rollBack.env.RAILWAY_ROLLBACK_TOKEN, '${{ secrets.RAILWAY_ROLLBACK_TOKEN }}');
  assert.equal(rollBack.env.FAILED_SHA, '${{ github.event.deployment.sha }}');
  assert.doesNotMatch(rollBack.run, /\$\{\{/);
});

test('it rolls back only after a deploy, and only when a real check failed', () => {
  assert.equal(
    rollBack.if,
    "failure() && github.event_name == 'deployment_status' && env.API_URL != '' && env.WEB_URL != ''",
  );
});

test('the issue is opened even when the rollback fails, and carries what it did', () => {
  assert.equal(rollBack['continue-on-error'], true);
  assert.equal(alarm.if, 'failure()');
  assert.ok(steps.indexOf(rollBack) < steps.indexOf(alarm));
  assert.match(rollBack.run, /roll-back\.txt/);
  assert.match(alarm.run, /roll-back\.txt/);
  assert.match(alarm.run, /docs\/engineering\/runbooks\/rollback\.md/);
});

test('a step that ran and said nothing is not reported as one that never ran', () => {
  assert.equal(alarm.env.ROLL_BACK, '${{ steps.roll-back.outcome }}');
  assert.match(alarm.run, /"\$ROLL_BACK" = skipped/);
  assert.doesNotMatch(smokeText, /RAILWAY_API_URL/);
});

test('the two deploys of one merge are checked one after the other, with the history', () => {
  assert.equal(smoke.concurrency, undefined);
  assert.equal(smoke.jobs.smoke.concurrency.group, 'post-deploy-smoke');
  const checkoutStep = steps.find((step) => step.uses?.startsWith('actions/checkout@'));
  assert.equal(checkoutStep.with['fetch-depth'], 0);
});
