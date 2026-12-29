import { Router } from 'express';

/**
 * Reads the built app's routes off its router, for the tests that sweep every
 * route. Test support only.
 */
interface Layer {
  route?: { path: string | string[]; stack: { method?: string; handle: Handler }[] };
  handle: { stack?: Layer[] };
}
type Handler = (request: unknown, response: unknown, next: unknown) => unknown;
type Use = (this: unknown, ...args: unknown[]) => unknown;

/** Where each router was mounted: Express keeps no readable prefix on its layers. */
const mountedAt = new WeakMap<object, string>();

/** Call before buildApp, and call what it returns once the app is built. */
export function recordMounts(): () => void {
  const prototype = Router.prototype as unknown as { use: Use };
  const original = prototype.use;
  prototype.use = function (...args) {
    const [path, ...handlers] = args;
    if (typeof path === 'string') {
      for (const handler of handlers)
        if (typeof handler === 'function') mountedAt.set(handler, path);
    }
    return original.apply(this, args);
  };
  return () => {
    prototype.use = original;
  };
}

export type RegisteredRoute = {
  /** Unique: several routers reuse a path such as /:id. */
  name: string;
  method: string;
  /** The pattern with the prefixes it is mounted under, such as /v1/listings/:listingId. */
  path: string;
};

/** Every registered route, each wrapped to add its name to `reached` when a request gets to it. */
export function watchRoutes(app: { router: unknown }, reached: Set<string>): RegisteredRoute[] {
  const found: RegisteredRoute[] = [];
  const walk = (stack: Layer[], prefix: string) => {
    for (const layer of stack) {
      if (layer.route) {
        // One route may be registered on a list of paths, each of them a route of its own here.
        const paths = [layer.route.path]
          .flat()
          .map((path) => `${prefix}${path}`.replace(/(.)\/$/, '$1'));
        const seen = new Set<string>();
        for (const step of layer.route.stack) {
          const method = step.method?.toUpperCase();
          if (!method || seen.has(method)) continue;
          seen.add(method);
          const added = paths.map((path, at) => ({
            name: `${found.length + at}: ${method} ${path}`,
            method,
            path,
          }));
          found.push(...added);
          const handle = step.handle;
          step.handle = (request, response, next) => {
            for (const { name } of added) reached.add(name);
            return handle(request, response, next);
          };
        }
      } else if (layer.handle.stack) {
        const mount = mountedAt.get(layer.handle) ?? '';
        walk(layer.handle.stack, `${prefix}${mount === '/' ? '' : mount}`);
      }
    }
  };
  walk((app.router as { stack: Layer[] }).stack, '');
  return found;
}
