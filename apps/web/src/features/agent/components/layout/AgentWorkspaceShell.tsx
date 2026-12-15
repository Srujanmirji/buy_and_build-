import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import { signOut, useSession } from '../../../../shared/stores/session.store';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';

interface AgentWorkspaceShellProps {
  title: string;
  children: React.ReactNode;
  showAddPropertyButton?: boolean;
}

export const AgentWorkspaceShell: React.FC<AgentWorkspaceShellProps> = ({
  title,
  children,
  showAddPropertyButton = true,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  // The signed-in account's own name. This used to come from the fake
  // application draft, so every agent's workspace greeted "Rajesh Kumar Sharma".
  const agentName = useSession()?.user.name || 'Agent';

  const isActive = (path: string) => location.pathname === path;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col" data-testid="agent-workspace-shell">
      <header className="bg-slate-900 text-white sticky top-0 z-40 border-b border-slate-800 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link
              to="/agent/dashboard"
              className="flex items-center gap-2 font-heading font-black text-white text-base"
            >
              <span>Buy N Build</span>
              <span className="bg-amber-500 text-brand-ink text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
                WORKSPACE
              </span>
            </Link>

            <span className="text-slate-700 hidden sm:inline">|</span>

            <div className="hidden sm:flex items-center gap-2">
              <span className="font-bold text-xs text-slate-200">{agentName}</span>
              <Badge
                variant="primary"
                className="bg-emerald-700 text-white text-[10px] font-black"
              >
                <MarketplaceIcon name="check" className="inline h-3.5 w-3.5 align-text-bottom" /> VERIFIED AGENT
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {showAddPropertyButton && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate('/agent/listings/new')}
                className="bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs px-4 py-2 rounded-xl shadow-md border-none cursor-pointer"
              >
                + Add Property
              </Button>
            )}

            <Link
              to="/agent/onboarding/public-profile"
              className="text-xs font-bold text-slate-300 hover:text-white px-2 py-1 rounded-lg hover:bg-slate-800 transition-colors hidden sm:inline"
            >
              <MarketplaceIcon name="eye" className="inline h-3.5 w-3.5 align-text-bottom" /> Profile Preview
            </Link>

            <Link
              to="/properties"
              className="text-xs font-bold text-slate-400 hover:text-white border-l border-slate-800 pl-3"
            >
              Marketplace ↗
            </Link>
          </div>
        </div>
      </header>

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="hidden lg:block lg:col-span-3 space-y-6">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-1">
            <span className="text-[10px] font-black uppercase text-slate-400 px-3 block mb-2 tracking-wider">
              AGENT NAVIGATION
            </span>

            <Link
              to="/agent/dashboard"
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                isActive('/agent/dashboard')
                  ? 'bg-amber-500 text-brand-ink shadow-sm font-black'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <MarketplaceIcon name="chart" className="h-4 w-4 shrink-0" /> Overview
            </Link>

            <Link
              to="/agent/listings"
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                location.pathname.startsWith('/agent/listings')
                  ? 'bg-amber-500 text-brand-ink shadow-sm font-black'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <MarketplaceIcon name="building" className="h-4 w-4 shrink-0" /> Property Listings
            </Link>

            <Link
              to="/agent/projects"
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                location.pathname.startsWith('/agent/projects')
                  ? 'bg-amber-500 text-brand-ink shadow-sm font-black'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <MarketplaceIcon name="crane" className="h-4 w-4 shrink-0" /> Projects
            </Link>

            <Link
              to="/properties/requirements/browse"
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition text-slate-700 hover:bg-slate-100"
            >
              <MarketplaceIcon name="users" className="h-4 w-4 shrink-0" /> Buyer requirements
            </Link>

            <Link
              to="/agent/earnings"
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                isActive('/agent/earnings')
                  ? 'bg-amber-500 text-brand-ink shadow-sm font-black'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <MarketplaceIcon name="rupee" className="h-4 w-4 shrink-0" /> Referral Earnings
            </Link>

            {/* Unimplemented / Disabled Links */}
            <div className="flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold text-slate-400 bg-slate-50 cursor-not-allowed">
              <span className="flex items-center gap-3"><MarketplaceIcon name="mail" className="inline h-3.5 w-3.5 align-text-bottom" /> Buyer Leads</span>
              <span className="text-[9px] font-black bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded">
                Coming Next
              </span>
            </div>

            <div className="flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold text-slate-400 bg-slate-50 cursor-not-allowed">
              <span className="flex items-center gap-3"><MarketplaceIcon name="calendar" className="inline h-3.5 w-3.5 align-text-bottom" /> Follow-ups</span>
              <span className="text-[9px] font-black bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded">
                Coming Next
              </span>
            </div>

            <Link
              to="/agent/onboarding/public-profile"
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
            >
              <MarketplaceIcon name="user" className="h-4 w-4 shrink-0" /> Public Profile
            </Link>

            <div className="flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold text-slate-400 bg-slate-50 cursor-not-allowed">
              <span className="flex items-center gap-3"><MarketplaceIcon name="users" className="inline h-3.5 w-3.5 align-text-bottom" /> Agency Team</span>
              <span className="text-[9px] font-black bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded">
                Agency Only
              </span>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-1">
            <span className="text-[10px] font-black uppercase text-slate-400 px-3 block mb-2 tracking-wider">
              ACCOUNT &amp; SUPPORT
            </span>

            <Link
              to="/account"
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
            >
              <MarketplaceIcon name="sliders" className="h-4 w-4 shrink-0" /> Account Settings
            </Link>

            <Link
              to="/support"
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
            >
              <MarketplaceIcon name="phone" className="h-4 w-4 shrink-0" /> Help &amp; Support
            </Link>

            {/*
              Was a plain <Link>, which navigated and left the session intact —
              hitting back put you straight back into the account.
            */}
            <button
              type="button"
              onClick={() => {
                void signOut().then(() => navigate('/auth'));
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold text-rose-700 hover:bg-rose-50 transition cursor-pointer bg-transparent border-none text-left"
            >
              <MarketplaceIcon name="logout" className="h-4 w-4 shrink-0" /> Sign Out
            </button>
          </div>
        </aside>

        <div className="lg:col-span-9 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <h1 className="font-heading font-black text-2xl text-slate-900">{title}</h1>
          </div>

          {children}
        </div>
      </div>

      <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-slate-900 border-t border-slate-800 text-white z-40 px-2 py-2">
        <div className="flex items-center justify-around text-[10px] font-bold">
          <Link
            to="/agent/dashboard"
            className={`flex flex-col items-center gap-1 ${
              isActive('/agent/dashboard') ? 'text-amber-400 font-black' : 'text-slate-400'
            }`}
          >
            <MarketplaceIcon name="chart" className="h-4 w-4 shrink-0" />
            <span>Overview</span>
          </Link>

          <Link
            to="/agent/listings"
            className={`flex flex-col items-center gap-1 ${
              location.pathname.startsWith('/agent/listings')
                ? 'text-amber-400 font-black'
                : 'text-slate-400'
            }`}
          >
            <MarketplaceIcon name="building" className="h-4 w-4 shrink-0" />
            <span>Listings</span>
          </Link>

          <Link
            to="/agent/earnings"
            className={`flex flex-col items-center gap-1 ${
              isActive('/agent/earnings') ? 'text-amber-400 font-black' : 'text-slate-400'
            }`}
          >
            <MarketplaceIcon name="rupee" className="h-4 w-4 shrink-0" />
            <span>Earnings</span>
          </Link>

          <Link
            to="/agent/onboarding/public-profile"
            className="flex flex-col items-center gap-1 text-slate-400 hover:text-white"
          >
            <MarketplaceIcon name="user" className="h-4 w-4 shrink-0" />
            <span>Profile</span>
          </Link>

          <Link
            to="/support"
            className="flex flex-col items-center gap-1 text-slate-400 hover:text-white"
          >
            <MarketplaceIcon name="message" className="h-4 w-4 shrink-0" />
            <span>Support</span>
          </Link>
        </div>
      </nav>
    </div>
  );
};
