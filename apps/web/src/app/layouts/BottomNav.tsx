import { NavLink } from 'react-router';
import { UnreadBadge } from '../../shared/components/UnreadBadge';
import { useLinkPrefetch } from '../../shared/lib/use-link-prefetch';

/** Home and Properties load data, so they are not fetched ahead (see useLinkPrefetch). */
const CODE_ONLY = new Set(['/materials', '/services', '/account']);

export function BottomNav() {
  const prefetch = useLinkPrefetch();
  const items = [
    {
      to: '/',
      label: 'Home',
      icon: (
        <svg className="w-5 h-5 mb-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
          />
        </svg>
      ),
    },
    {
      to: '/properties',
      label: 'Properties',
      icon: (
        <svg className="w-5 h-5 mb-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5m0 0h4m-4 0V11h4v10m-4-10H7v10"
          />
        </svg>
      ),
    },
    {
      to: '/materials',
      label: 'Materials',
      icon: (
        <svg className="w-5 h-5 mb-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
          />
        </svg>
      ),
    },
    {
      to: '/services',
      label: 'Services',
      icon: (
        <svg className="w-5 h-5 mb-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
          />
        </svg>
      ),
    },
    {
      to: '/account',
      label: 'Account',
      icon: (
        <svg className="w-5 h-5 mb-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
          />
        </svg>
      ),
    },
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed bottom-0 left-0 z-50 flex h-16 w-full items-center justify-around rounded-t-2xl border-t border-slate-200 bg-white/95 px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] shadow-[0_-8px_28px_rgba(9,38,52,0.1)] backdrop-blur-xl md:hidden [@media(max-height:275px)]:relative"
    >
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          prefetch={CODE_ONLY.has(item.to) ? prefetch : 'none'}
          end={item.to === '/'}
          className={({ isActive }) =>
            `relative flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center rounded-xl p-1.5 text-[11px] font-semibold leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              isActive
                ? 'bg-blue-50 font-bold text-primary'
                : 'text-slate-600 hover:bg-slate-100 hover:text-primary'
            }`
          }
        >
          {item.icon}
          <span>{item.label}</span>
          {item.to === '/account' ? (
            <UnreadBadge className="absolute left-1/2 top-0.5 ml-1" />
          ) : null}
        </NavLink>
      ))}
    </nav>
  );
}
