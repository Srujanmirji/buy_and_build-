import { useState } from 'react';
import { Link } from 'react-router';
import { Card } from '@buybuild/ui/Card';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import type { SellingType } from '../types';
import { SELLER_SUPPORT_EMAIL, SUPPORT_PHONE } from '../../../shared/lib/contact-details';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

interface SellerOnboardingLandingProps {
  onStartSelling: (selectedTypes: SellingType[]) => void;
  onContinueApplication: () => void;
}

export function SellerOnboardingLanding({
  onStartSelling,
  onContinueApplication,
}: SellerOnboardingLandingProps) {
  const [selectedTypes, setSelectedTypes] = useState<SellingType[]>([
    'materials',
    'properties',
    'services',
  ]);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const toggleType = (type: SellingType) => {
    setSelectedTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    );
  };

  const isMaterialsSelected = selectedTypes.includes('materials');

  const faqs = [
    {
      q: 'What verification documents are required to start selling materials?',
      a: 'To sell construction materials, full business verification is required. You will need your GSTIN certificate, business registration proof, business PAN, registered bank account details, and a cancelled cheque.',
    },
    {
      q: 'Can individuals list properties or offer services without GSTIN?',
      a: 'Yes! Property listings and local service profiles require personal identity verification only (Aadhaar & PAN). GSTIN and business registration are not mandatory for personal property listers or individual trade service professionals.',
    },
    {
      q: 'Are property and service leads contact-only?',
      a: 'Yes. Buy & Build enforces strict contact-only leads for Properties and Services. Verified buyers can request phone reveals. We never take online bookings or service payments.',
    },
    {
      q: 'How long does the verification review process take?',
      a: 'Personal verification is usually completed within 24 hours. Full seller/business verification for materials takes 1–2 business days after document submission.',
    },
  ];

  return (
    <div className="w-full bg-slate-50 min-h-screen pb-16" data-testid="seller-landing">
      <div className="bg-slate-900 text-slate-300 border-b border-slate-800 px-4 sm:px-6 lg:px-8 py-2.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-amber-400">Seller Centre</span>
            <span className="text-slate-600">•</span>
            <span className="font-medium text-slate-300">
              Hubballi–Dharwad &amp; Regional Merchant Hub
            </span>
          </div>
          <div className="flex items-center gap-4 font-bold">
            <a href="#help" className="hover:text-amber-400 transition-colors hidden sm:inline">
              Need Help?
            </a>
            <Link to="/auth" className="hover:text-amber-400 transition-colors">
              Existing Seller Sign In
            </Link>
          </div>
        </div>
      </div>

      <section className="relative bg-gradient-to-br from-brand-ink via-slate-800 to-slate-950 text-white py-16 px-4 sm:px-6 lg:px-8 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(#F9F9F9_1px,transparent_1px)] opacity-10 [background-size:16px_16px]" />
        <div className="max-w-5xl mx-auto text-center space-y-6 relative z-10">
          <span className="inline-block bg-amber-500/20 border border-amber-400/60 text-amber-300 font-extrabold text-xs uppercase tracking-widest px-4 py-1.5 rounded-full shadow-sm">
            VERIFIED CONSTRUCTION &amp; PROPERTY PLATFORM
          </span>

          <h1 className="font-heading font-black text-3xl sm:text-5xl lg:text-6xl text-white tracking-tight leading-tight max-w-4xl mx-auto">
            Grow Your Business with{' '}
            <span className="text-amber-400 font-black">Buy &amp; Build</span>
          </h1>

          <p className="text-slate-200 text-base sm:text-lg max-w-2xl mx-auto font-medium leading-relaxed">
            Select whether you are registering as a General Marketplace Seller / Service Provider or
            a Verified Real Estate Agent.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-6 text-left max-w-4xl mx-auto">
            <div className="bg-slate-900/90 border-2 border-amber-400 p-6 rounded-3xl space-y-4 shadow-2xl hover:border-amber-300 transition-all flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="flex gap-2 text-amber-300">
                    <MarketplaceIcon name="box" className="h-8 w-8" />
                    <MarketplaceIcon name="tool" className="h-8 w-8" />
                  </span>
                  <span className="bg-amber-400 text-brand-ink font-black text-[11px] px-3 py-1 rounded-full uppercase tracking-wider shadow-sm">
                    SELLER TRACK
                  </span>
                </div>
                <div>
                  <h3 className="font-heading font-black text-xl text-white">
                    Marketplace Seller / Provider
                  </h3>
                  <p className="text-xs text-slate-300 font-medium leading-relaxed mt-1">
                    Sell construction materials (cement, steel), list owner properties, or offer
                    local trade labor services.
                  </p>
                </div>
              </div>
              <div className="pt-4 border-t border-slate-700/80 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-300">
                  GSTIN / Identity Verification
                </span>
                <button
                  type="button"
                  onClick={() => onStartSelling(selectedTypes)}
                  className="bg-amber-500 hover:bg-amber-400 text-brand-ink font-black text-xs px-5 py-2.5 rounded-xl border-none shadow-md cursor-pointer shrink-0 transition-colors"
                >
                  Start Seller Setup →
                </button>
              </div>
            </div>

            <div className="bg-slate-900/90 border-2 border-emerald-400 p-6 rounded-3xl space-y-4 shadow-2xl hover:border-emerald-300 transition-all flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="flex gap-2 text-emerald-300">
                    <MarketplaceIcon name="building" className="h-8 w-8" />
                    <MarketplaceIcon name="briefcase" className="h-8 w-8" />
                  </span>
                  <span className="bg-emerald-400 text-slate-950 font-black text-[11px] px-3 py-1 rounded-full uppercase tracking-wider shadow-sm">
                    REAL ESTATE AGENT TRACK
                  </span>
                </div>
                <div>
                  <h3 className="font-heading font-black text-xl text-white">
                    Real Estate Agent / Broker
                  </h3>
                  <p className="text-xs text-slate-300 font-medium leading-relaxed mt-1">
                    Independent brokers, agency owners, corporate developers, and authorized team
                    associates.
                  </p>
                </div>
              </div>
              <div className="pt-4 border-t border-slate-700/80 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-300">
                  Identity &amp; KYC Verification
                </span>
                <Link
                  to="/agent"
                  className="bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs px-5 py-2.5 rounded-xl shadow-md cursor-pointer inline-flex items-center shrink-0 transition-colors"
                >
                  Agent Onboarding →
                </Link>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
            <button
              type="button"
              onClick={onContinueApplication}
              className="w-full sm:w-auto text-slate-200 border border-slate-600 bg-slate-800/90 hover:bg-slate-700 text-xs font-bold px-6 py-3 rounded-xl transition-colors shadow-md cursor-pointer"
            >
              Continue Existing Application
            </button>
          </div>

          <div className="pt-10 border-t border-slate-800/80 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs font-bold text-slate-200 max-w-4xl mx-auto">
            <div className="flex items-center justify-center gap-2 bg-slate-800/90 py-2.5 px-3 rounded-xl border border-slate-700">
              <MarketplaceIcon name="lock" className="h-4 w-4 shrink-0" />
              <span>Secure Verification</span>
            </div>
            <div className="flex items-center justify-center gap-2 bg-slate-800/90 py-2.5 px-3 rounded-xl border border-slate-700">
              <MarketplaceIcon name="pin" className="h-4 w-4 shrink-0" />
              <span>Local Customer Reach</span>
            </div>
            <div className="flex items-center justify-center gap-2 bg-slate-800/90 py-2.5 px-3 rounded-xl border border-slate-700">
              <MarketplaceIcon name="file" className="h-4 w-4 shrink-0" />
              <span>Simple Listing Management</span>
            </div>
            <div className="flex items-center justify-center gap-2 bg-slate-800/90 py-2.5 px-3 rounded-xl border border-slate-700">
              <MarketplaceIcon name="chart" className="h-4 w-4 shrink-0" />
              <span>Dedicated Dashboard</span>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8">
        <div className="text-center space-y-2">
          <h2 className="font-heading font-extrabold text-2xl sm:text-3xl text-slate-900">
            Choose Your Selling Path
          </h2>
          <p className="text-slate-600 text-sm max-w-xl mx-auto font-medium">
            Select one or multiple avenues to start listing on Buy &amp; Build. Tailored
            verification rules apply.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card
            interactive
            onClick={() => toggleType('materials')}
            className={`p-6 cursor-pointer border-2 transition-all flex flex-col justify-between ${
              selectedTypes.includes('materials')
                ? 'border-amber-500 bg-amber-50/40 shadow-md'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <MarketplaceIcon name="box" className="h-8 w-8 text-amber-600" />
                <input
                  type="checkbox"
                  checked={selectedTypes.includes('materials')}
                  onChange={() => {}}
                  className="w-5 h-5 accent-amber-500 rounded cursor-pointer"
                  aria-label="Select Sell Materials"
                />
              </div>

              <div>
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="font-heading font-black text-lg text-slate-900">Sell Materials</h3>
                </div>
                <Badge
                  variant="secondary"
                  className="bg-amber-100 text-amber-900 text-[10px] font-black uppercase mb-2"
                >
                  Full Business Verification Required
                </Badge>
                <p className="text-xs text-slate-600 leading-relaxed font-medium">
                  Supply contractors and builders with cement, steel, lumber, concrete, hardware,
                  and finishing supplies. Manage bulk pricing, inventory, and site delivery zones.
                </p>
              </div>

              <ul className="space-y-1.5 text-xs text-slate-700 font-semibold border-t border-slate-100 pt-3">
                <li className="flex items-center gap-2">
                  <MarketplaceIcon name="check" className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  Catalogue &amp; Bulk Ordering
                </li>
                <li className="flex items-center gap-2">
                  <MarketplaceIcon name="check" className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  Inventory Sync &amp; Orders
                </li>
                <li className="flex items-center gap-2">
                  <MarketplaceIcon name="check" className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  Delivery Zone Controls
                </li>
              </ul>
            </div>

            <div className="pt-4 border-t border-slate-200/60 mt-4">
              <span className="text-[11px] font-extrabold text-amber-900 block">
                Requires: GSTIN, Business PAN, Bank Proof
              </span>
            </div>
          </Card>

          <Card
            interactive
            onClick={() => toggleType('properties')}
            className={`p-6 cursor-pointer border-2 transition-all flex flex-col justify-between ${
              selectedTypes.includes('properties')
                ? 'border-amber-500 bg-amber-50/40 shadow-md'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <MarketplaceIcon name="building" className="h-8 w-8 text-amber-600" />
                <input
                  type="checkbox"
                  checked={selectedTypes.includes('properties')}
                  onChange={() => {}}
                  className="w-5 h-5 accent-amber-500 rounded cursor-pointer"
                  aria-label="Select List Properties"
                />
              </div>

              <div>
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="font-heading font-black text-lg text-slate-900">
                    List Properties
                  </h3>
                </div>
                <Badge
                  variant="neutral"
                  className="bg-slate-100 text-slate-800 text-[10px] font-bold uppercase mb-2"
                >
                  Personal Verification Required
                </Badge>
                <p className="text-xs text-slate-600 leading-relaxed font-medium">
                  Market residential plots, apartments, villas, commercial rentals, and industrial
                  lots directly to verified property buyers. Contact-based enquiries only.
                </p>
              </div>

              <ul className="space-y-1.5 text-xs text-slate-700 font-semibold border-t border-slate-100 pt-3">
                <li className="flex items-center gap-2">
                  <MarketplaceIcon name="check" className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  Verified Buyer Lead Unlocks
                </li>
                <li className="flex items-center gap-2">
                  <MarketplaceIcon name="check" className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  Zero Broker Spam Protection
                </li>
                <li className="flex items-center gap-2">
                  <MarketplaceIcon name="check" className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  Direct Enquiry Routing
                </li>
              </ul>
            </div>

            <div className="pt-4 border-t border-slate-200/60 mt-4 space-y-2">
              <span className="text-[11px] font-extrabold text-slate-700 block">
                Requires: Aadhaar &amp; PAN Verification
              </span>
              <Link
                to="/agent"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 text-xs font-black text-amber-700 hover:text-amber-900 bg-amber-100/80 hover:bg-amber-200/80 px-3 py-1.5 rounded-lg transition-colors"
              >
                <span>Real Estate Agent? Apply Here →</span>
              </Link>
            </div>
          </Card>

          <Card
            interactive
            onClick={() => toggleType('services')}
            className={`p-6 cursor-pointer border-2 transition-all flex flex-col justify-between ${
              selectedTypes.includes('services')
                ? 'border-amber-500 bg-amber-50/40 shadow-md'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <MarketplaceIcon name="tool" className="h-8 w-8 text-amber-600" />
                <input
                  type="checkbox"
                  checked={selectedTypes.includes('services')}
                  onChange={() => {}}
                  className="w-5 h-5 accent-amber-500 rounded cursor-pointer"
                  aria-label="Select Offer Services"
                />
              </div>

              <div>
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="font-heading font-black text-lg text-slate-900">Offer Services</h3>
                </div>
                <Badge
                  variant="neutral"
                  className="bg-slate-100 text-slate-800 text-[10px] font-bold uppercase mb-2"
                >
                  Personal Verification Required
                </Badge>
                <p className="text-xs text-slate-600 leading-relaxed font-medium">
                  Promote specialized trade labor, architectural design, contracting, electrical,
                  and plumbing services to active site owners. Contact-based leads only.
                </p>
              </div>

              <ul className="space-y-1.5 text-xs text-slate-700 font-semibold border-t border-slate-100 pt-3">
                <li className="flex items-center gap-2">
                  <MarketplaceIcon name="check" className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  Local Trade Portfolio Showcase
                </li>
                <li className="flex items-center gap-2">
                  <MarketplaceIcon name="check" className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  Verified Rating &amp; Review Badges
                </li>
                <li className="flex items-center gap-2">
                  <MarketplaceIcon name="check" className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  Direct Customer Call Leads
                </li>
              </ul>
            </div>

            <div className="pt-4 border-t border-slate-200/60 mt-4">
              <span className="text-[11px] font-extrabold text-slate-700 block">
                Requires: Identity &amp; Skill Verification
              </span>
            </div>
          </Card>
        </div>

        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs font-semibold flex items-center gap-3">
          <span className="text-base shrink-0">ℹ️</span>
          <p>
            {isMaterialsSelected
              ? 'Selling Materials requires full business verification (GSTIN, Business PAN, & Bank Details). Property and Service listings require personal identity verification and review approval.'
              : 'Property and Service listings require personal identity verification (Aadhaar & PAN). Submitting verification documents enables review but does not guarantee automatic approval.'}
          </p>
        </div>

        <div className="text-center pt-2">
          <Button
            variant="primary"
            size="lg"
            onClick={() => onStartSelling(selectedTypes)}
            className="bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-sm px-8 py-3.5 shadow-md border-none"
          >
            Start Onboarding Wizard →
          </Button>
        </div>
      </section>

      <section className="py-16 px-4 sm:px-6 lg:px-8 bg-white border-t border-b border-slate-200">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="text-center space-y-2">
            <h2 className="font-heading font-extrabold text-2xl sm:text-3xl text-slate-900">
              How It Works
            </h2>
            <p className="text-slate-600 text-sm max-w-lg mx-auto font-medium">
              Four simple steps to get your seller profile live on Buy &amp; Build.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              {
                step: '1',
                title: 'Create Account',
                desc: 'Register your seller profile with legal name, mobile number, and email verification.',
              },
              {
                step: '2',
                title: 'Complete Verification',
                desc: 'Upload personal KYC (Aadhaar/PAN) or full business documents based on selected selling paths.',
              },
              {
                step: '3',
                title: 'Wait for Review',
                desc: 'Our compliance team reviews credentials within 24–48 hours to ensure marketplace trust.',
              },
              {
                step: '4',
                title: 'Publish Listings',
                desc: 'Publish approved properties, service profiles, or start receiving construction material orders.',
              },
            ].map((item) => (
              <div key={item.step} className="flex flex-col items-center text-center space-y-3">
                <span className="w-12 h-12 rounded-full bg-amber-500 text-brand-ink font-black text-lg flex items-center justify-center shadow-sm">
                  {item.step}
                </span>
                <h3 className="font-heading font-bold text-base text-slate-900">{item.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed font-medium">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-12">
        <div className="text-center space-y-2">
          <h2 className="font-heading font-extrabold text-2xl sm:text-3xl text-slate-900">
            Why Sell on Buy &amp; Build?
          </h2>
          <p className="text-slate-600 text-sm max-w-lg mx-auto font-medium">
            Designed specifically for Indian construction, real estate, and trade service providers.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card className="p-6 space-y-3">
            <MarketplaceIcon name="pin" className="h-8 w-8 text-brand-ink" />
            <h3 className="font-heading font-bold text-base text-slate-900">
              Reach Relevant Local Buyers
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed font-medium">
              Connect directly with verified homebuilders, developers, and project managers in
              Hubballi–Dharwad and surrounding regions.
            </p>
          </Card>

          <Card className="p-6 space-y-3">
            <MarketplaceIcon name="lock" className="h-8 w-8 text-brand-ink" />
            <h3 className="font-heading font-bold text-base text-slate-900">
              Build Trust Through Verification
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed font-medium">
              Showcase verified identity and business credentials to stand out from unverified local
              listings.
            </p>
          </Card>

          <Card className="p-6 space-y-3">
            <MarketplaceIcon name="chart" className="h-8 w-8 text-brand-ink" />
            <h3 className="font-heading font-bold text-base text-slate-900">
              Manage Everything in One Place
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed font-medium">
              Track material orders, customer enquiries, property lead unlocks, and business
              availability from a single dashboard.
            </p>
          </Card>
        </div>
      </section>

      <section id="help" className="py-16 px-4 sm:px-6 lg:px-8 bg-white border-t border-slate-200">
        <div className="max-w-4xl mx-auto space-y-10">
          <div className="text-center space-y-2">
            <h2 className="font-heading font-extrabold text-2xl sm:text-3xl text-slate-900">
              Frequently Asked Questions &amp; Support
            </h2>
            <p className="text-slate-600 text-sm font-medium">
              Find answers regarding onboarding, document requirements, and verification timelines.
            </p>
          </div>

          <div className="space-y-4">
            {faqs.map((faq, idx) => (
              <div
                key={faq.q}
                className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/50"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  className="w-full p-4 text-left flex items-center justify-between font-heading font-bold text-sm text-slate-900 hover:bg-slate-100 transition-colors"
                >
                  <span>{faq.q}</span>
                  <span className="text-slate-400 font-extrabold text-lg">
                    {openFaq === idx ? '−' : '+'}
                  </span>
                </button>

                {openFaq === idx && (
                  <div className="p-4 pt-0 text-xs text-slate-600 leading-relaxed font-medium bg-white border-t border-slate-100">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="p-6 rounded-2xl bg-slate-900 text-white flex flex-col sm:flex-row items-center justify-between gap-6">
            <div>
              <h3 className="font-heading font-bold text-base">
                Need Assistance with Verification?
              </h3>
              <p className="text-xs text-slate-300 font-medium mt-1">
                Our seller support team is available Monday to Saturday, 9 AM – 7 PM.
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              className="bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs px-5 py-2.5 shrink-0 border-none"
              onClick={() =>
                alert(
                  `Email: ${SELLER_SUPPORT_EMAIL}${SUPPORT_PHONE ? `\nPhone: ${SUPPORT_PHONE}` : ''}`,
                )
              }
            >
              Contact Support
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
