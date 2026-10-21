import { Suspense } from 'react';
import { Outlet, ScrollRestoration } from 'react-router';
import { SkipLink } from '../../shared/components/SkipLink';
import { Header } from './Header';
import { MobileHeader } from './MobileHeader';
import { PremiumPriceNotice } from '../../shared/components/PremiumPriceNotice';
import { BottomNav } from './BottomNav';
import { Footer } from './Footer';
import { LoadingFallback } from '../../shared/components/LoadingFallback';
import { StorageNotice } from '../../shared/components/StorageNotice';
import { RequireOnboarding } from '../../shared/components/RequireOnboarding';

export function AppShell() {
  return (
    // Wraps the whole shell rather than individual routes: an unfinished
    // account must be caught wherever it tries to go, including routes added
    // later that nobody remembers to guard.
    <RequireOnboarding>
      <div className="min-h-screen min-w-0 flex flex-col bg-surface text-on-surface antialiased max-w-full pb-20 md:pb-0">
        {/* A client-side navigation keeps the old scroll position, so moving from
          halfway down a listing page to a new one lands you halfway down that
          one. React Router's own component handles it, and unlike a
          scroll-to-top effect it RESTORES the previous position on back and
          forward rather than throwing it away. */}
        <ScrollRestoration />
        <SkipLink />
        <Header />
        <MobileHeader />
        <PremiumPriceNotice />
        <main id="main-content" tabIndex={-1} className="flex-1 w-full focus:outline-none">
          <Suspense fallback={<LoadingFallback />}>
            <Outlet />
          </Suspense>
        </main>
        <Footer />
        <BottomNav />
        <StorageNotice />
      </div>
    </RequireOnboarding>
  );
}

// Route module: the framework renders the default export for this path.
export default AppShell;
