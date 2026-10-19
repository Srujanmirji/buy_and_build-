import { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router';
import { SkipLink } from './SkipLink';
import { Header } from './Header';
import { MobileHeader } from './MobileHeader';
import { BottomNav } from './BottomNav';
import { Footer } from './Footer';
import { HomeFooter } from '../features/home/components/HomeFooter';
import { LoadingFallback } from './LoadingFallback';

export function AppShell() {
  const isHome = useLocation().pathname === '/';
  return (
    <div
      data-home={isHome}
      className="app-shell min-h-screen flex flex-col bg-surface text-on-surface antialiased max-w-full overflow-x-hidden pb-20 md:pb-0"
    >
      <SkipLink />
      <Header />
      <MobileHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 w-full focus:outline-none">
        <Suspense fallback={<LoadingFallback />}>
          <Outlet />
        </Suspense>
      </main>
      {isHome ? <HomeFooter /> : <Footer />}
      <BottomNav />
    </div>
  );
}
