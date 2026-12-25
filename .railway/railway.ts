import { defineRailway, github, postgres, project, redis, service, volume } from "railway/iac";
// This repository manages only its own resources in the environment. Other
// repositories export their own partial name.
// See https://docs.railway.com/infrastructure-as-code#multi-repo-projects
export const partial = "buy_and_build-";
export default defineRailway(() => {
  // Postgres and Redis as they run in production, copied from `railway config
  // pull` on 9 Dec 2026, so a lost project can be rebuilt from this file. Their
  // passwords and URLs are Railway's own variables and are not written here.
  // Postgres has a public TCP proxy on 5432: the nightly backup (db-backup.yml)
  // and local tools reach it through DATABASE_PUBLIC_URL.
  const Postgres = postgres("Postgres", { region: "asia-southeast1-eqsg3a", volume: { allowOnlineResize: true, region: "asia-southeast1-eqsg3a", sizeMB: 5000 } });
  Postgres.deploy = { limitOverride: { containers: { cpu: 2, memoryBytes: 2000000000 } }, multiRegionConfig: { "asia-southeast1-eqsg3a": { numReplicas: 1 } } };
  Postgres.networking = { privateNetworkEndpoint: "postgres", tcpProxies: { "5432": {} } };
  // A cache, not a store: nothing is saved to disk (--save ''), and the oldest
  // keys go first when 256 MB is full.
  const Redis = redis("Redis", { region: "asia-southeast1-eqsg3a", volume: { allowOnlineResize: true, region: "asia-southeast1-eqsg3a", sizeMB: 500 } });
  Redis.deploy = { limitOverride: { containers: { cpu: 1, memoryBytes: 2000000000 } }, multiRegionConfig: { "asia-southeast1-eqsg3a": { numReplicas: 1 } }, startCommand: "/bin/sh -c \"rm -rf $RAILWAY_VOLUME_MOUNT_PATH/lost+found/ && exec docker-entrypoint.sh redis-server --requirepass $REDIS_PASSWORD --maxmemory 256mb --maxmemory-policy allkeys-lru --save '' --dir $RAILWAY_VOLUME_MOUNT_PATH\"" };
  Redis.networking = { privateNetworkEndpoint: "redis" };
  // Alerts at 80, 95 and 100 % full. A volume can grow while online; shrinking
  // or removing one is destructive, and `railway config apply` asks first.
  const postgresVolume = volume("postgres-volume", { alerts: { usage: { "100": {}, "80": {}, "95": {} } }, allowOnlineResize: true, region: "asia-southeast1-eqsg3a", sizeMB: 5000 });
  const redisVolume = volume("redis-volume", { alerts: { usage: { "100": {}, "80": {}, "95": {} } }, allowOnlineResize: true, region: "asia-southeast1-eqsg3a", sizeMB: 500 });

  const buy_and_build = service("buy_and_build-", {
    source: github("Srujanmirji/buy_and_build-", { branch: "main", checkSuites: true }),
    build: { buildCommand: "pnpm install --frozen-lockfile --prod=false && pnpm --filter @buybuild/backend build", buildEnvironment: "V3", builder: "RAILPACK", watchPatterns: ["apps/api/**", "packages/contracts/**", "packages/config/**", "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml"] },
    // Node itself must be the main process: pnpm exits at once on SIGTERM,
    // which would stop the container before requests in flight finish.
    start: "sh -c 'cd apps/api && exec node dist/src/server.js'",
    // /live, not /health: Railway keeps calling this path after the deploy is
    // live and restarts a copy that keeps failing it, using up restart retries.
    // /health asks Postgres, so a database fault or a busy pool would restart
    // healthy copies. A deploy is still gated on a working database: the process
    // does not listen until Postgres has answered (apps/api/src/main.ts).
    // Order: the code that answers a new path goes live first, and `railway
    // config apply` comes second (docs/engineering/runbooks/rollback.md).
    healthcheck: "/live",
    healthcheckTimeout: 60,
    replicas: { "asia-southeast1-eqsg3a": 2 },
    // Carried over from railway.json; the migrate command drops it.
    // preDeployCommand applies pending migrations once per deploy, before the
    // new code takes traffic; if it fails, the deploy stops and the old version
    // keeps serving. The old code still runs against the new schema while the
    // deploy rolls out, so every migration must be expand-contract (see
    // docs/engineering/migrations.md).
    deploy: {
      // A list, as Railway stores it, so `railway config plan` shows no change.
      preDeployCommand: ["sh -c 'cd apps/api && exec node ../../node_modules/drizzle-kit/bin.cjs migrate --config=db/drizzle.config.ts'"],
      drainingSeconds: 15,
      overlapSeconds: 0,
      restartPolicyType: "ON_FAILURE",
      restartPolicyMaxRetries: 5,
    },
    networking: { privateNetworkEndpoint: "buyandbuild" },
  });

  // The website: React Router in server mode. VITE_* values are inlined at
  // build time, so they must be set on this service before it builds. It
  // reaches the API over the private network via API_ORIGIN.
  const web = service("web", {
    source: github("Srujanmirji/buy_and_build-", { branch: "main", checkSuites: true }),
    build: { buildCommand: "pnpm install --frozen-lockfile --prod=false && pnpm --filter @buybuild/frontend build", buildEnvironment: "V3", builder: "RAILPACK", watchPatterns: ["apps/web/**", "packages/**", "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml"] },
    // nodeLinker is hoisted, so the bin is a symlink to a node script at the repo
    // root: node itself is the main process and receives SIGTERM directly.
    start: "sh -c 'cd apps/web && exec ../../node_modules/.bin/react-router-serve ./build/server/index.js'",
    // Not "/": the home page calls the API, and an API blip must not fail the web deploy.
    healthcheck: "/robots.txt",
    healthcheckTimeout: 60,
    replicas: { "asia-southeast1-eqsg3a": 1 },
    deploy: { drainingSeconds: 15, limitOverride: { containers: { cpu: 2, memoryBytes: 2000000000 } }, overlapSeconds: 0, restartPolicyType: "ON_FAILURE", restartPolicyMaxRetries: 5 },
  });

  return project("powerful-enthusiasm", {
    // Variable values stay out of this file: their names, purposes and owners
    // are listed in docs/engineering/ENVIRONMENT.md.
    variables: { managed: false },
    resources: [Postgres, Redis, buy_and_build, web, postgresVolume, redisVolume],
  });
});
