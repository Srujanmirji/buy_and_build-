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
    deploy: { drainingSeconds: 15, overlapSeconds: 0, restartPolicyType: "ON_FAILURE", restartPolicyMaxRetries: 5 },
    networking: { privateNetworkEndpoint: "buyandbuild" },
  });

  return project("powerful-enthusiasm", {
    variables: { managed: false },
    resources: [buy_and_build],
  });
});
