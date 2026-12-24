import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { resetPremiumCache } from '../shared/api/premium.api';

/**
 * Let React Router's data router navigate under jsdom.
 *
 * jsdom supplies `AbortController`/`AbortSignal` but not `Request`, so `Request`
 * comes from Node's undici. undici brand-checks `init.signal` against *its own*
 * AbortSignal, which jsdom's globals have shadowed and made unreachable — so
 * every jsdom signal is rejected with:
 *
 *   RequestInit: Expected signal ("AbortSignal {}") to be an instance of AbortSignal
 *
 * React Router builds a `Request` (carrying an abort signal) for every
 * navigation, so without this shim `router.navigate()`, loader `redirect()`,
 * and `<Navigate>` all throw and silently fail to navigate — route-level
 * redirect tests then pass for the wrong reason.
 *
 * The shim retries without the signal when undici rejects it. The only thing
 * lost is aborting an in-flight navigation, which no test depends on; real
 * browsers have one consistent AbortSignal and never take this path.
 */
const UndiciRequest = globalThis.Request;

class JsdomCompatRequest extends UndiciRequest {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    try {
      super(input, init);
    } catch (error) {
      const isSignalBrandCheck =
        error instanceof TypeError && /instance of AbortSignal/.test(error.message);
      if (!isSignalBrandCheck || !init?.signal) throw error;

      const rest: RequestInit = { ...init };
      delete rest.signal;
      super(input, rest);
    }
  }
}

globalThis.Request = JsdomCompatRequest as unknown as typeof Request;

/**
 * jsdom has <dialog> but not its methods. Enough of them for components that
 * open one: `open` toggles, and closing and Escape fire their events as a browser would.
 * Skipped in a `@vitest-environment node` file, which has no DOM at all.
 */
if (
  typeof HTMLDialogElement !== 'undefined' &&
  typeof HTMLDialogElement.prototype.showModal !== 'function'
) {
  // As a browser does: Escape inside the top dialog sends it `cancel`, then closes it.
  function cancelOnEscape(this: HTMLDialogElement, event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented || !this.open) return;
    if ((event.target as Element).closest('dialog') !== this) return;
    if (this.dispatchEvent(new Event('cancel', { cancelable: true }))) this.close();
  }
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.open = true;
    this.addEventListener('keydown', cancelOnEscape);
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
}

afterEach(() => {
  cleanup();
  // The premium store is module-level and would otherwise carry one test's
  // answer into the next.
  resetPremiumCache();
  // A test that navigates leaves jsdom on that URL.
  if (typeof window !== 'undefined') window.history.replaceState({}, '', '/');
});
