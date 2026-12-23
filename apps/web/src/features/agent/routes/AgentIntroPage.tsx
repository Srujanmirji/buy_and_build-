import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import { Badge } from '@buybuild/ui/Badge';
import { Card } from '@buybuild/ui/Card';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

export const meta = () => [
  { title: 'Real Estate Agent Centre — Buy N Build' },
  {
    name: 'description',
    content:
      'For real estate agents and builders: apply once, and after our team approves you, list properties for sale and rent on Buy N Build and hear from buyers directly.',
  },
];

export function AgentIntroPage() {
  const navigate = useNavigate();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="bg-slate-50 min-h-screen pb-20" data-testid="agent-intro-page">
      <div className="bg-white border-b border-slate-200 py-3 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="flex items-center gap-2 font-heading font-black text-slate-900 text-base"
            >
              <span>Buy N Build</span>
              <span className="bg-amber-500 text-brand-ink text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
                AGENT CENTRE
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-4 text-xs font-bold">
            <Link to="/support" className="text-slate-600 hover:text-slate-900 hidden sm:inline">
              Agent Support
            </Link>
            <Link to="/agent/login" className="text-amber-700 hover:text-amber-900 font-extrabold">
              Existing Agent Sign In →
            </Link>
            <Link
              to="/properties"
              className="text-slate-500 hover:text-slate-900 border-l border-slate-200 pl-4"
            >
              Back to Marketplace
            </Link>
          </div>
        </div>
      </div>

      <div className="bg-gradient-to-br from-brand-ink via-brand-green-dark to-slate-950 text-white py-20 px-4 md:px-8 border-b border-emerald-950 relative overflow-hidden">
        <div className="max-w-5xl mx-auto text-center space-y-6 relative z-10">
          <Badge
            variant="primary"
            className="bg-emerald-800/90 text-emerald-200 border-emerald-700/80 px-3.5 py-1 text-xs font-bold uppercase tracking-wider"
          >
            OFFICIAL REAL ESTATE AGENT NETWORK
          </Badge>
          <h1 className="font-heading font-black text-3xl sm:text-5xl md:text-6xl tracking-tight leading-tight">
            Grow Your Property Business with Buy N Build
          </h1>
          <p className="text-emerald-100/90 text-sm sm:text-base md:text-lg max-w-3xl mx-auto font-medium leading-relaxed">
            Connect directly with home buyers, investors, and tenants across India. Manage
            your property listings, build a public profile our team has reviewed, and receive
            enquiries.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
            <button
              type="button"
              onClick={() => navigate('/agent/onboarding/agent-type')}
              className="w-full sm:w-auto bg-amber-500 hover:bg-amber-600 text-brand-ink font-black px-8 py-3.5 rounded-xl shadow-lg transition hover:scale-102 cursor-pointer text-sm"
            >
              Become an Agent →
            </button>
            <button
              type="button"
              onClick={() => navigate('/agent/onboarding/account')}
              className="w-full sm:w-auto bg-white/10 hover:bg-white/20 text-white font-bold px-8 py-3.5 rounded-xl border border-white/20 transition-colors cursor-pointer text-sm"
            >
              Continue Existing Application
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 md:px-8 py-16 space-y-16">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <Card className="p-6 bg-white border border-slate-200 rounded-2xl space-y-3">
            <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
              <MarketplaceIcon name="building" className="h-7 w-7" />
            </div>
            <h2 className="font-heading font-bold text-lg text-slate-900">
              Direct Contact-Gated Leads
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              No booking tokens or fake appointments. Buyers unlock verified contact details to
              call you directly.
            </p>
          </Card>

          <Card className="p-6 bg-white border border-slate-200 rounded-2xl space-y-3">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
              <MarketplaceIcon name="shield" className="h-7 w-7" />
            </div>
            <h2 className="font-heading font-bold text-lg text-slate-900">
              Agent Profiles
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Build buyer trust with reviewed identity, business, and authorization details on your
              property listings and public profile.
            </p>
          </Card>

          <Card className="p-6 bg-white border border-slate-200 rounded-2xl space-y-3">
            <div className="w-12 h-12 rounded-xl bg-sky-100 text-sky-800 flex items-center justify-center font-bold">
              <MarketplaceIcon name="briefcase" className="h-7 w-7" />
            </div>
            <h2 className="font-heading font-bold text-lg text-slate-900">
              Unified Account Access
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Use your single Buy N Build account for buying, material enquiries, and managing your
              professional agent listings.
            </p>
          </Card>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm space-y-8">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="font-heading font-black text-2xl text-slate-900">
              Agent Onboarding Verification Overview
            </h2>
            <p className="text-xs text-slate-600 mt-1 font-medium">
              We maintain strict quality &amp; compliance standards for all property agents on our
              platform.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-4">
              <h3 className="font-heading font-bold text-base text-slate-900 flex items-center gap-2">
                <MarketplaceIcon name="file" className="h-4 w-4 shrink-0" /> Required Document
                Checklist
              </h3>
              <ul className="space-y-2.5 text-xs font-semibold text-slate-700">
                <li className="flex items-center gap-2">
                  <MarketplaceIcon name="check" className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Your Aadhaar number (we keep only the last 4 digits)</span>
                </li>
                <li className="flex items-center gap-2">
                  <MarketplaceIcon name="check" className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>PAN Card for Identity &amp; Tax Compliance</span>
                </li>
                <li className="flex items-center gap-2">
                  <MarketplaceIcon name="check" className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Agency Authorization Letter (when applicable)</span>
                </li>
                <li className="flex items-center gap-2">
                  <MarketplaceIcon name="check" className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Agency Authorization Letter (For Agency Team Members)</span>
                </li>
                <li className="flex items-center gap-2">
                  <MarketplaceIcon name="check" className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Proof of Registered Business Office Address</span>
                </li>
              </ul>
            </div>

            <div className="space-y-4">
              <h3 className="font-heading font-bold text-base text-slate-900 flex items-center gap-2">
                <MarketplaceIcon name="sliders" className="h-4 w-4 shrink-0" /> How Onboarding Works
              </h3>
              <ol className="space-y-3 text-xs font-semibold text-slate-700 list-decimal list-inside">
                <li>Select Agent Subtype (Independent, Agency Owner, Associate, etc.)</li>
                <li>Verify Mobile &amp; Email Contact Information</li>
                <li>
                  Upload Identity KYC Documents (your PAN is encrypted; we keep only the last four
                  Aadhaar digits)
                </li>
                <li>Provide Professional Details &amp; Specializations</li>
                <li>Customize Public Profile Preview &amp; Contact Preferences</li>
                <li>Submit for Background &amp; Compliance Review</li>
              </ol>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <h2 className="font-heading font-black text-2xl text-slate-900">
            Frequently Asked Questions
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="p-5 bg-white border border-slate-200 space-y-2">
              <h3 className="font-bold text-slate-900 text-sm">
                Can I use my existing buyer account?
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Yes! You do not need to create a separate login. Your existing Buy N Build buyer
                profile can be upgraded to an Agent profile.
              </p>
            </Card>

            <Card className="p-5 bg-white border border-slate-200 space-y-2">
              <h3 className="font-bold text-slate-900 text-sm">
                When does my Agent access become active?
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Agent access remains inactive until your application status is reviewed and approved
                by our verification desk.
              </p>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default AgentIntroPage;
