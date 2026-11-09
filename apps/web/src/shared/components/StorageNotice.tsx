import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@buybuild/ui/Button';
import { Modal } from '@buybuild/ui/Modal';

const COOKIE_CONSENT_KEY = 'buybuild_cookie_consent_v1';
const OPEN_COOKIE_SETTINGS_EVENT = 'buybuild:open-cookie-settings';

interface CookieConsentPreferences {
  version: 1;
  analytics: boolean;
  marketing: boolean;
  updatedAt: string;
}

function getCookieConsent(): CookieConsentPreferences | null {
  try {
    const raw = localStorage.getItem(COOKIE_CONSENT_KEY);
    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;

    const candidate = parsed as Record<string, unknown>;
    if (
      candidate.version !== 1 ||
      typeof candidate.analytics !== 'boolean' ||
      typeof candidate.marketing !== 'boolean' ||
      typeof candidate.updatedAt !== 'string'
    ) {
      return null;
    }

    return {
      version: 1,
      analytics: candidate.analytics,
      marketing: candidate.marketing,
      updatedAt: candidate.updatedAt,
    };
  } catch {
    return null;
  }
}

export function openCookieSettings(): void {
  window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS_EVENT));
}

const CONSENT_CHANGED_EVENT = 'buybuild:cookie-consent-changed';

/**
 * Whether this visitor allowed optional analytics. False on the server, on
 * first paint and until they say yes; follows the choice when it changes,
 * here or in another tab.
 */
export function useAnalyticsConsent(): boolean {
  const [isAllowed, setIsAllowed] = useState(false);

  useEffect(() => {
    const read = () => setIsAllowed(getCookieConsent()?.analytics === true);
    const onStorage = (event: StorageEvent) => {
      if (event.key === COOKIE_CONSENT_KEY) read();
    };
    read();
    window.addEventListener(CONSENT_CHANGED_EVENT, read);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CONSENT_CHANGED_EVENT, read);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return isAllowed;
}

export function StorageNotice() {
  /**
   * Hidden until the browser says otherwise.
   *
   * Consent lives in localStorage, which the server render cannot read, so
   * asking during render would put the banner in the HTML for everyone — shown
   * to visitors who have already answered, and indexed as part of the page.
   */
  const [isBannerVisible, setIsBannerVisible] = useState(false);

  useEffect(() => {
    setIsBannerVisible(getCookieConsent() === null);
  }, []);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    const openSettings = () => {
      const saved = getCookieConsent();
      setAnalytics(saved?.analytics ?? false);
      setMarketing(saved?.marketing ?? false);
      setIsSettingsOpen(true);
    };

    window.addEventListener(OPEN_COOKIE_SETTINGS_EVENT, openSettings);
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS_EVENT, openSettings);
  }, []);

  const saveConsent = (nextAnalytics: boolean, nextMarketing: boolean) => {
    const preferences: CookieConsentPreferences = {
      version: 1,
      analytics: nextAnalytics,
      marketing: nextMarketing,
      updatedAt: new Date().toISOString(),
    };

    try {
      localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(preferences));
    } catch {
      // The choice still applies for this visit when browser storage is unavailable.
    }
    window.dispatchEvent(new Event(CONSENT_CHANGED_EVENT));
    setAnalytics(nextAnalytics);
    setMarketing(nextMarketing);
    setIsBannerVisible(false);
    setIsSettingsOpen(false);
  };

  return (
    <>
      {isBannerVisible ? (
        <aside
          aria-label="Cookie consent"
          className="fixed inset-x-3 bottom-20 z-40 mx-auto max-w-5xl rounded-2xl border border-outline-variant bg-white p-4 shadow-[0_18px_50px_rgba(9,38,52,0.2)] md:bottom-6 md:p-5"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="mb-1 text-xs font-extrabold uppercase tracking-[0.12em] text-primary">
                Your cookie choices
              </p>
              <p className="text-sm leading-6 text-slate-700">
                We use essential storage for sign-in, location and saved forms. Optional analytics
                and marketing storage stay off unless you allow them.{' '}
                <Link
                  to="/privacy#cookies"
                  className="font-bold text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
                >
                  Privacy details
                </Link>
              </p>
            </div>
            <div className="grid w-full shrink-0 grid-cols-1 gap-2 sm:grid-cols-3 lg:w-auto">
              <Button variant="outline" onClick={openCookieSettings}>
                Cookie settings
              </Button>
              <Button variant="ghost" onClick={() => saveConsent(false, false)}>
                Reject optional
              </Button>
              <Button onClick={() => saveConsent(true, true)}>Accept all</Button>
            </div>
          </div>
        </aside>
      ) : null}

      <Modal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        title="Cookie settings"
      >
        <p className="mb-4 leading-6">
          Choose which optional storage Buy &amp; Build may use. You can change this choice anytime
          from the footer.
        </p>

        <div className="space-y-3">
          <div className="rounded-xl border border-outline-variant bg-slate-50 p-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-bold text-on-surface">Essential storage</p>
                <p className="mt-1 text-xs leading-5">
                  Required for security, sign-in, cart, location and saved forms.
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                Always active
              </span>
            </div>
          </div>

          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-outline-variant p-4">
            <span>
              <span className="block font-bold text-on-surface">Analytics cookies</span>
              <span className="mt-1 block text-xs leading-5">
                Help us understand feature usage and improve performance.
              </span>
            </span>
            <input
              type="checkbox"
              checked={analytics}
              onChange={(event) => setAnalytics(event.target.checked)}
              className="mt-1 h-5 w-5 shrink-0 accent-primary"
            />
          </label>

          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-outline-variant p-4">
            <span>
              <span className="block font-bold text-on-surface">Marketing cookies</span>
              <span className="mt-1 block text-xs leading-5">
                Allow relevant campaign measurement and promotional personalisation.
              </span>
            </span>
            <input
              type="checkbox"
              checked={marketing}
              onChange={(event) => setMarketing(event.target.checked)}
              className="mt-1 h-5 w-5 shrink-0 accent-primary"
            />
          </label>
        </div>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => saveConsent(false, false)}>
            Reject optional
          </Button>
          <Button onClick={() => saveConsent(analytics, marketing)}>Save preferences</Button>
        </div>
      </Modal>
    </>
  );
}
