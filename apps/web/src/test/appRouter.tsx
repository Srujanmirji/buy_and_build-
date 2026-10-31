import type { ComponentType } from 'react';
import { RouterProvider, createMemoryRouter, useLoaderData, type RouteObject } from 'react-router';
import routeConfig from '../routes';
import { RouteErrorBoundary } from '../shared/components/RouteErrorBoundary';

/**
 * The real route table, as something a test can render.
 *
 * `src/routes.ts` is framework configuration: it names files, not components,
 * because the server build needs to split them. A test cannot render a string,
 * so this resolves each file to its module — the one in the configuration, not
 * a second table written alongside it, which would pass while the real routes
 * said something else.
 */
type ConfigEntry = {
  readonly path?: string;
  readonly index?: boolean;
  readonly id?: string;
  readonly file: string;
  readonly children?: readonly ConfigEntry[];
};

/** What the framework does: hand the loader's data to the route component. */
function WithLoaderData({ Component }: { Component: ComponentType<{ loaderData?: unknown }> }) {
  return <Component loaderData={useLoaderData()} />;
}

// Only where routes.ts points: a wider glob would pull in the test files
// themselves and register every suite inside whichever one imported this.
const modules = import.meta.glob(
  ['../app/**/*.{ts,tsx}', '../features/**/*.{ts,tsx}', '../seo/**/*.ts', '!../**/*.test.{ts,tsx}', '!../**/__tests__/**'],
  { eager: true },
) as Record<
  string,
  {
    default?: ComponentType<{ loaderData?: unknown }>;
    loader?: () => unknown;
    ErrorBoundary?: ComponentType;
  }
>;

function toRouteObject(entry: ConfigEntry): RouteObject {
  const module = modules[`../${entry.file}`];

  if (!module) {
    throw new Error(`routes.ts points at ${entry.file}, which does not exist.`);
  }

  const { default: Component, loader, ErrorBoundary } = module;

  return {
    id: entry.id,
    path: entry.path,
    index: entry.index,
    loader,
    // A route module with no component is one whose loader answers for it:
    // the catch-all that throws a 404.
    ...(Component
      ? { element: loader ? <WithLoaderData Component={Component} /> : <Component /> }
      : {}),
    // Where the route module has its own boundary, the error renders in place
    // of that route — inside the shell, with the header and footer intact.
    ...(ErrorBoundary ? { errorElement: <ErrorBoundary /> } : {}),
    children: entry.children?.map(toRouteObject),
  } as RouteObject;
}

export const appRoutes: RouteObject[] = (routeConfig as readonly ConfigEntry[]).map((entry) => ({
  ...toRouteObject(entry),
  // The framework puts this on the root route; here the shell is the root.
  errorElement: <RouteErrorBoundary />,
}));

/** The app at `/`, for tests that do not care which route they are on. */
export function App() {
  return <RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: ['/'] })} />;
}
