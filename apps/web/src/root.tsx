import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { Links, Meta, Outlet, Scripts } from 'react-router';
import type { LinksFunction, LoaderFunctionArgs, MetaFunction } from 'react-router';
import { ConsentedInsights } from './shared/components/ConsentedInsights';
import { RouteErrorBoundary } from './shared/components/RouteErrorBoundary';
import { SESSION_REFUSED_EVENT } from './shared/api/problem';
import { publicUrl } from './shared/lib/public-url';
import { verifyStoredSession } from './shared/stores/session.store';
import './styles/global.css';
import './styles/marketplace.css';

export const links: LinksFunction = () => [
  { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32.png' },
  { rel: 'icon', type: 'image/png', sizes: '512x512', href: '/favicon-512.png' },
  { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
  { rel: 'manifest', href: '/site.webmanifest' },
  // Every page sets its text in Inter: fetch it with the page rather than after
  // the stylesheet asks for it. Manrope (headings in the account and dashboards,
  // not the home or property pages) and the ₹ file load when a page uses them.
  { rel: 'preload', href: '/fonts/inter-latin.woff2', as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' },
];

/** The site's own address, which every public page's canonical link is built on (shared/lib/page-meta.ts). */
export function loader({ request }: LoaderFunctionArgs) {
  return { origin: publicUrl(request).origin };
}

/** It never changes during a visit, so moving between pages does not ask the server for it again. */
export function shouldRevalidate() {
  return false;
}

export const meta: MetaFunction = () => [
  { title: 'Buy N Build' },
  {
    name: 'description',
    content:
      'Buy N Build — Indian marketplace for construction materials, property discovery, and local services directory.',
  },
];

/**
 * The document. What index.html used to be, now rendered per request so a
 * route can set its own title, description and canonical link.
 */
export function Layout({ children }: { children: ReactNode }) {
  return (
    // theme.js adds the dark class before React reads the document.
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="theme-color" content="#FF6E42" />
        <Meta />
        {/*
          Blocking, and ahead of the stylesheets, so a dark page is never
          painted light first. Our own file, which the policy's 'self' allows.
        */}
        <script src="/theme.js" />
        {/*
          Stylesheets carry no nonce. The policy allows inline styles already
          (`style-src 'unsafe-inline'`, which the fonts need), so a nonce here
          buys nothing — and because only the server render knows it, letting
          it through would make every stylesheet tag differ from what the
          browser renders and fail hydration. The scripts, which the policy
          does gate, still take theirs from the request.
        */}
        <Links nonce="" />
      </head>
      <body className="bg-slate-50 text-slate-900 antialiased min-h-screen max-w-full overflow-x-hidden">
        {children}
        <ConsentedInsights />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  /**
   * After hydration, and again when a later call is refused: ask the server
   * whether the session we think we have is real. Without this the app can
   * render a signed-in header over a page that is entirely "Sign in to continue".
   */
  useEffect(() => {
    const verify = () => void verifyStoredSession();
    verify();
    window.addEventListener(SESSION_REFUSED_EVENT, verify);
    // A sign-out made without a connection is sent once it is back.
    window.addEventListener('online', verify);
    return () => {
      window.removeEventListener(SESSION_REFUSED_EVENT, verify);
      window.removeEventListener('online', verify);
    };
  }, []);

  return <Outlet />;
}

/**
 * Anything thrown while a route renders, loads or acts lands here — including
 * on the server, where a crash would otherwise send a blank document.
 */
export { RouteErrorBoundary as ErrorBoundary };
