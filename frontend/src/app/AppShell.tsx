import { Suspense } from 'react';
import { Outlet } from 'react-router';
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
