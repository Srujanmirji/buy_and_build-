import { Suspense } from 'react';
import { Outlet, ScrollRestoration } from 'react-router';
import { SkipLink } from './SkipLink';
import { Header } from './Header';
import { MobileHeader } from './MobileHeader';
import { BottomNav } from './BottomNav';
import { Footer } from './Footer';
import { LoadingFallback } from './LoadingFallback';
import { StorageNotice } from './StorageNotice';

export function AppShell() {
  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface antialiased max-w-full overflow-x-hidden pb-20 md:pb-0">
      {/* A client-side navigation keeps the old scroll position, so moving from
          halfway down a listing page to a new one lands you halfway down that
          one. React Router's own component handles it, and unlike a
          scroll-to-top effect it RESTORES the previous position on back and
          forward rather than throwing it away. */}
      <ScrollRestoration />
      <SkipLink />
      <Header />
      <MobileHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 w-full focus:outline-none">
        <Suspense fallback={<LoadingFallback />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      <BottomNav />
      <StorageNotice />
    </div>
  );
}
