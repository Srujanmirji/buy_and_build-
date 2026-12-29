/**
 * Deploys the version that was live before when the check after a deploy fails.
 *
 *   FAILED_SHA=<commit> RAILWAY_ROLLBACK_TOKEN=<project token> \
 *   API_URL=<address> WEB_URL=<address> node scripts/roll-back.mjs
 *
 * Run from a checkout of main with its history. Without a token it does nothing.
 * What it prints becomes the text of the issue, one sentence for each service.
 */
import { execFileSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const RAILWAY_API = 'https://backboard.railway.com/graphql/v2';
const MIGRATIONS = 'apps/api/db/migrations';
const COMMIT = /^[0-9a-f]{40}$/;
const WAIT_MS = 15_000;
const LOOKS = 20; // 5 minutes
const CALL_TIMEOUT_MS = 30_000;

// These never took the place of what was running before them.
const NEVER_RAN = ['SKIPPED', 'FAILED', 'NEEDS_APPROVAL'];
const IN_PROGRESS = ['BUILDING', 'DEPLOYING', 'INITIALIZING', 'QUEUED', 'WAITING'];
const LIVE = ['SUCCESS', 'CRASHED', 'SLEEPING'];
const WAS_LIVE = ['REMOVED', 'SUCCESS', 'SLEEPING', 'REMOVING'];

/**
 * What to do with each service, from deployments listed newest first. The
 * database and the cache have no commit, so they are never listed.
 */
export function decide(deployments, failed, migrationsChanged) {
  const byService = new Map();
  for (const deployment of deployments) {
    const { id } = deployment.service;
    byService.set(id, [...(byService.get(id) ?? []), deployment]);
  }

  const plans = [...byService.values()].flatMap((list) => {
    const at = list.findIndex(({ status }) => !NEVER_RAN.includes(status));
    if (at === -1 || !list.some(({ meta }) => meta?.commitHash)) return [];
    const newest = list[at];
    const commit = newest.meta?.commitHash;
    const { service } = newest;
    if (commit === failed && IN_PROGRESS.includes(newest.status)) {
      return [{ service, action: 'wait' }];
    }
    if (commit !== failed || !LIVE.includes(newest.status)) return [{ service, action: 'leave' }];

    const good = list
      .slice(at + 1)
      .find(
        ({ status, meta }) =>
          WAS_LIVE.includes(status) && meta?.commitHash && meta.commitHash !== failed,
      );
    if (!good) return [{ service, action: 'none' }];
    return [{ service, action: 'roll-back', to: good.meta.commitHash }];
  });

  // Half a rollback would leave the website and the API apart, so one service
  // that cannot go back holds the other. Old code on a changed schema needs a
  // person to read the rollback-ok notes first.
  let why;
  if (plans.some(({ action }) => action === 'none')) {
    why = 'the other service cannot go back, and the two have to match';
  } else if (
    plans.some(({ action, to }) => action === 'roll-back' && migrationsChanged(to, failed))
  ) {
    why =
      'database migrations changed since, so a person has to read their rollback-ok notes first';
  }
  if (!why) return plans;
  return plans.map((plan) =>
    plan.action === 'roll-back' ? { ...plan, action: 'held', why } : plan,
  );
}

const say = (sentence) => process.stdout.write(`${sentence}\n`);
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

/** Asked of GitHub each time, because a merge can land while this waits. */
const newestOnMain = () => git('ls-remote', 'origin', 'HEAD').split(/\s/)[0];

function migrationsChanged(good, bad) {
  if (!COMMIT.test(good)) throw new Error('Railway listed a commit that is not a commit hash');
  if (git('merge-base', good, bad) !== good) throw new Error(`${good} is not earlier than ${bad}`);
  return git('diff', '--name-only', good, bad, '--', MIGRATIONS) !== '';
}

async function ask(url, token, query, variables) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Project-Access-Token': token },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Railway answered with status ${response.status}`);
  // A refusal also comes back as 200, with "errors" in the body.
  const { data, errors } = await response.json();
  if (errors) throw new Error(`Railway answered: ${errors.map((e) => e.message).join('; ')}`);
  return data;
}

/**
 * The workflow's three checks once more. What failed may have been one service
 * still waiting for the other, and by now both have been deployed.
 */
async function isHealthy({ API_URL: api, WEB_URL: web }) {
  const read = async (address) => {
    const response = await fetch(address, { signal: AbortSignal.timeout(CALL_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`status ${response.status}`);
    return response.text();
  };
  try {
    await read(`${api}/health`);
    await read(`${web}/`);
    return (await read(`${web}/v1/geo/areas?district=Dharwad`)).includes('"areas":["');
  } catch {
    return false;
  }
}

/** The plans, once nothing is still deploying the failed commit. */
async function plansWhenSettled(railway, ids, failed) {
  for (let look = 0; ; look++) {
    // 100 is a ceiling: a last good version further back than that is not found.
    const { deployments } = await railway(
      `query ($projectId: String!, $environmentId: String!) {
        deployments(first: 100, input: { projectId: $projectId, environmentId: $environmentId }) {
          edges { node { status meta service { id name } } }
        }
      }`,
      ids,
    );
    const nodes = deployments.edges.map(({ node }) => node);
    const plans = decide(nodes, failed, migrationsChanged);
    const waiting = plans.filter(({ action }) => action === 'wait');
    if (waiting.length === 0) return plans;
    if (look === LOOKS) {
      const names = waiting.map(({ service }) => service.name).join(' and ');
      throw new Error(`${names} was still deploying the failed commit after 5 minutes`);
    }
    await sleep(WAIT_MS);
  }
}

async function main(env, token, url) {
  const { FAILED_SHA: failed } = env;
  if (!token) {
    say(
      'Not rolled back: automatic rollback is switched off (there is no RAILWAY_ROLLBACK_TOKEN secret).',
    );
    return;
  }
  // Before it is put in a header: the error for a bad one would quote it.
  if (!/^[\x21-\x7e]+$/.test(token)) {
    throw new Error('the RAILWAY_ROLLBACK_TOKEN secret is not one line of plain characters');
  }
  if (!COMMIT.test(failed)) throw new Error('FAILED_SHA is not a commit hash');
  // The workflow's curl takes an address without a scheme and `fetch` does not,
  // which would make a healthy site look down here.
  if (![env.API_URL, env.WEB_URL].every((address) => /^https?:\/\//.test(address))) {
    throw new Error('SMOKE_API_URL and SMOKE_WEB_URL have to start with https://');
  }
  // Only the newest commit on main is ever rolled back, which is what stops a
  // loop: the version put back is not the newest, so if production still fails
  // after it, nothing more is deployed.
  const isPassed = () => {
    if (newestOnMain() === failed) return false;
    say(
      `Not rolled back: commit ${failed} is no longer the newest on main. If an automatic rollback put it back, nothing more is deployed.`,
    );
    return true;
  };
  if (isPassed()) return;

  const railway = (query, variables) => ask(url, token, query, variables);
  const { projectToken } = await railway('query { projectToken { projectId environmentId } }');
  const plans = await plansWhenSettled(railway, projectToken, failed);
  if (plans.length === 0) throw new Error('Railway listed no deployment of a service');

  if (plans.some(({ action }) => action === 'roll-back')) {
    if (await isHealthy(env)) {
      say(
        'Not rolled back: production passed the same checks a moment later. Look at why they failed.',
      );
      return;
    }
    if (isPassed()) return;
  }

  let isRolledBack = false;
  for (const { service, action, to, why } of plans) {
    const { id, name } = service;
    if (action === 'leave') {
      say(
        `Left ${name} alone: the failed commit is not what it runs now, or another version is on its way.`,
      );
      continue;
    }
    if (action === 'none') {
      say(
        `Could not roll back ${name}: Railway's last 100 deployments show no earlier live version.`,
      );
      process.exitCode = 1;
      continue;
    }
    if (action === 'held') {
      say(`Did not roll back ${name} to commit ${to}, which was live before: ${why}.`);
      process.exitCode = 1;
      continue;
    }
    // A deploy of the old commit, not Railway's rollback: that also restores the
    // old deployment's variables, and variables here are edited by hand.
    try {
      await railway(
        `mutation ($serviceId: String!, $environmentId: String!, $commitSha: String) {
          serviceInstanceDeployV2(serviceId: $serviceId, environmentId: $environmentId, commitSha: $commitSha)
        }`,
        { serviceId: id, environmentId: projectToken.environmentId, commitSha: to },
      );
      say(`Rolled ${name} back to commit ${to}; Railway is building it now.`);
      isRolledBack = true;
    } catch (error) {
      say(`Could not roll back ${name}: ${hide(error.message, token)}.`);
      process.exitCode = 1;
      if (!isRolledBack) {
        say('Nothing else was rolled back, so that the website and the API still match.');
        return;
      }
    }
  }
  if (isRolledBack) {
    say(
      'That is the version that was live before, not one known to be healthy: run the Post-deploy smoke workflow once it is up. Then revert the change on main, or the next merge ships it again.',
    );
  }
}

// An error message can quote a header, and this text goes into a public issue.
const hide = (text, token) => (token ? text.replaceAll(token, '***') : text);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const token = (process.env.RAILWAY_ROLLBACK_TOKEN ?? '').trim();
  // The other address is for the tests; the workflow does not set it.
  main(process.env, token, process.env.RAILWAY_API_URL || RAILWAY_API).catch((error) => {
    say(`Not rolled back: ${hide(error.message, token)}.`);
    process.exitCode = 1;
  });
}
