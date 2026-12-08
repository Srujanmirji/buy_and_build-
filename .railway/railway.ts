import { defineRailway, github, project, service } from "railway/iac";
// This repository manages only its own resources in the environment. Other
// repositories export their own partial name.
// See https://docs.railway.com/infrastructure-as-code#multi-repo-projects
export const partial = "buy_and_build-";
export default defineRailway(() => {
  const buy_and_build = service("buy_and_build-", {
    source: github("Srujanmirji/buy_and_build-", { branch: "main", checkSuites: true }),
    build: { buildCommand: "pnpm install --frozen-lockfile --prod=false && pnpm --filter @buybuild/backend build", buildEnvironment: "V3", builder: "RAILPACK", watchPatterns: ["apps/api/**", "packages/contracts/**", "packages/config/**", "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml"] },
    // Node itself must be the main process: pnpm exits at once on SIGTERM,
    // which would stop the container before requests in flight finish.
    start: "sh -c 'cd apps/api && exec node dist/src/server.js'",
    healthcheck: "/health",
    healthcheckTimeout: 60,
    replicas: { "asia-southeast1-eqsg3a": 2 },
    // Carried over from railway.json; the migrate command drops it.
    // preDeployCommand applies pending migrations once per deploy, before the
    // new code takes traffic; if it fails, the deploy stops and the old version
    // keeps serving. The old code still runs against the new schema while the
    // deploy rolls out, so every migration must be expand-contract (see
    // docs/engineering/migrations.md).
    deploy: {
      preDeployCommand: "sh -c 'cd apps/api && exec node ../../node_modules/drizzle-kit/bin.cjs migrate --config=db/drizzle.config.ts'",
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
    deploy: { drainingSeconds: 15, overlapSeconds: 0, restartPolicyType: "ON_FAILURE", restartPolicyMaxRetries: 5 },
  });

  return project("powerful-enthusiasm", {
    variables: { managed: false },
    resources: [buy_and_build, web],
  });
});
