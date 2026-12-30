import { useState } from 'react';
import { Link } from 'react-router';
import { Card } from '@buybuild/ui/Card';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import type { SellingType } from '../types';
import { SELLER_SUPPORT_EMAIL, SUPPORT_PHONE } from '../../../shared/lib/contact-details';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { ServicesLinkCard } from './ServicesLinkCard';

interface SellerOnboardingLandingProps {
  onStartSelling: (selectedTypes: SellingType[]) => void;
  onContinueApplication: () => void;
}

const SELLER_TYPES: SellingType[] = ['materials'];

export function SellerOnboardingLanding({
  onStartSelling,
  onContinueApplication,
}: SellerOnboardingLandingProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const faqs = [
    {
      q: 'What verification documents are required to start selling materials?',
      a: 'To sell construction materials, we check who you are and where you trade. The form asks for your name, date of birth, Aadhaar (only the last 4 digits are kept), PAN, address, and your business name and address. Add a GSTIN only if you are registered for GST.',
    },
    {
      q: 'How do I list a property?',
      a: 'Not through this application. Anyone signed in can post a property for free from Post Property in the properties section; an owner’s listing goes live straight away and our team checks it after. Agents’ and builders’ listings wait for our approval. Real estate agents apply through the agent portal.',
    },
    {
      q: 'Are property and service leads contact-only?',
      a: 'Yes. Leads for Properties and Services are contact-only. Signed-in buyers can ask to see your number. We never take online bookings or service payments.',
    },
    {
      q: 'How long does the verification review process take?',
      a: 'Material seller applications are reviewed after you send your documents; you see the decision on your application page.',
    },
  ];

  return (
    <div className="w-full bg-slate-50 min-h-screen pb-16" data-testid="seller-landing">
      <div className="bg-slate-900 text-slate-300 border-b border-slate-800 px-4 sm:px-6 lg:px-8 py-2.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-amber-400 dark:text-amber-300">Seller Centre</span>
            <span className="text-slate-600">•</span>
            <span className="font-medium text-slate-300">
              Material sellers across India
            </span>
          </div>
          <div className="flex items-center gap-4 font-bold">
            <a href="#help" className="hover:text-amber-400 dark:hover:text-amber-300 transition-colors hidden sm:inline">
              Need Help?
            </a>
            <Link to="/auth" className="hover:text-amber-400 dark:hover:text-amber-300 transition-colors">
              Existing Seller Sign In
            </Link>
          </div>
        </div>
      </div>

      <section className="relative bg-gradient-to-br from-brand-ink via-slate-800 to-slate-950 text-white py-16 px-4 sm:px-6 lg:px-8 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(#F9F9F9_1px,transparent_1px)] opacity-10 [background-size:16px_16px]" />
        <div className="max-w-5xl mx-auto text-center space-y-6 relative z-10">
          <span className="inline-block bg-amber-500/20 border border-amber-400/60 text-amber-300 dark:text-amber-200 font-extrabold text-xs uppercase tracking-widest px-4 py-1.5 rounded-full shadow-sm">
            CONSTRUCTION &amp; PROPERTY MARKETPLACE
          </span>

          <h1 className="font-heading font-black text-3xl sm:text-5xl lg:text-6xl text-white tracking-tight leading-tight max-w-4xl mx-auto">
            Grow Your Business with{' '}
            <span className="text-amber-400 font-black">Buy N Build</span>
          </h1>

          <p className="text-slate-200 text-base sm:text-lg max-w-2xl mx-auto font-medium leading-relaxed">
            Choose whether you are registering as a materials seller or a real estate agent. To list a
            service business, use Services.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-6 text-left max-w-4xl mx-auto">
            <div className="bg-slate-900/90 border-2 border-amber-400 p-6 rounded-3xl space-y-4 shadow-2xl hover:border-amber-300 transition flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="flex gap-2 text-amber-300">
                    <MarketplaceIcon name="box" className="h-8 w-8" />
                  </span>
                  <span className="bg-amber-400 text-brand-ink font-black text-[11px] px-3 py-1 rounded-full uppercase tracking-wider shadow-sm">
                    SELLER TRACK
                  </span>
                </div>
                <div>
                  <h3 className="font-heading font-black text-xl text-white">
                    Materials Seller
                  </h3>
                  <p className="text-xs text-slate-300 font-medium leading-relaxed mt-1">
                    Sell construction materials such as cement and steel to local builders and contractors.
                  </p>
                </div>
              </div>
              <div className="pt-4 border-t border-slate-700/80 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-300">
                  Identity &amp; business check
                </span>
                <button
                  type="button"
                  onClick={() => onStartSelling(SELLER_TYPES)}
                  className="bg-amber-500 hover:bg-amber-400 text-brand-ink font-black text-xs px-5 py-2.5 min-h-[44px] rounded-xl border-none shadow-md cursor-pointer shrink-0 transition-colors"
                >
                  Start Seller Setup →
                </button>
              </div>
            </div>

            <div className="bg-slate-900/90 border-2 border-emerald-400 p-6 rounded-3xl space-y-4 shadow-2xl hover:border-emerald-300 transition flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="flex gap-2 text-emerald-300">
                    <MarketplaceIcon name="building" className="h-8 w-8" />
                    <MarketplaceIcon name="briefcase" className="h-8 w-8" />
                  </span>
                  <span className="bg-emerald-400 text-slate-950 dark:text-[#092634] font-black text-[11px] px-3 py-1 rounded-full uppercase tracking-wider shadow-sm">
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
                  className="bg-emerald-400 hover:bg-emerald-300 dark:hover:bg-[#83C1D5] text-slate-950 dark:text-[#092634] font-black text-xs px-5 py-2.5 rounded-xl shadow-md cursor-pointer inline-flex items-center shrink-0 transition-colors"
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
              className="w-full sm:w-auto text-slate-200 border border-slate-600 bg-slate-800/90 hover:bg-slate-700 text-xs font-bold px-6 py-3 min-h-[44px] rounded-xl transition-colors shadow-md cursor-pointer"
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
            Where to List
          </h2>
          <p className="text-slate-600 text-sm max-w-xl mx-auto font-medium">
            Sell materials here. Properties and services have their own places to list.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card className="p-6 border-2 border-amber-500 bg-amber-50/40 shadow-md flex flex-col justify-between">
            <div className="space-y-4">
              <MarketplaceIcon name="box" className="h-8 w-8 text-amber-600" />

              <div>
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="font-heading font-black text-lg text-slate-900">Sell Materials</h3>
                </div>
                <Badge
                  variant="secondary"
                  className="bg-amber-100 text-amber-900 text-[10px] font-black uppercase mb-2"
                >
                  Our Team Checks Your Details
                </Badge>
                <p className="text-xs text-slate-600 leading-relaxed font-medium">
                  Supply contractors and builders with cement, steel, lumber, concrete, hardware,
                  and finishing supplies. Manage bulk pricing, inventory, and the pincodes you serve.
                </p>
              </div>

              <ul className="space-y-1.5 text-xs text-slate-700 font-semibold border-t border-slate-100 pt-3">
                <li className="flex items-center gap-2">
                  <MarketplaceIcon name="check" className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  Catalogue &amp; Bulk Pricing
                </li>
                <li className="flex items-center gap-2">
                  <MarketplaceIcon name="check" className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  Stock &amp; Enquiries
                </li>
                <li className="flex items-center gap-2">
                  <MarketplaceIcon name="check" className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  Pincodes You Serve
                </li>
              </ul>
            </div>

            <div className="pt-4 border-t border-slate-200/60 mt-4">
              <span className="text-[11px] font-extrabold text-amber-900 block">
                Needs: identity, PAN and business address. GSTIN only if registered.
              </span>
            </div>
          </Card>

          {/* Properties are not part of the seller application: anyone can post
              one straight away from the property section. */}
          <Card className="p-6 border-2 border-dashed border-slate-300 bg-white flex flex-col justify-between">
            <div className="space-y-3">
              <MarketplaceIcon name="building" className="h-8 w-8 text-slate-500" />
              <h3 className="font-heading font-black text-lg text-slate-900">Listing a property?</h3>
              <p className="text-xs text-slate-600 leading-relaxed font-medium">
                You do not need this application. Post your flat, house, shop or plot for free; it
                goes live straight away and our team checks it after. Agents' and builders' listings wait for our approval.
              </p>
            </div>
            <div className="pt-4 mt-4 flex flex-wrap gap-2">
              <Link
                to="/properties/post"
                className="inline-flex min-h-[44px] items-center rounded-lg bg-slate-900 px-4 text-xs font-black text-white hover:bg-slate-700"
              >
                Post a property
              </Link>
              <Link
                to="/agent"
                className="inline-flex min-h-[44px] items-center rounded-lg bg-amber-100/80 px-4 text-xs font-black text-amber-800 hover:bg-amber-200/80"
              >
                Real estate agent? Apply here
              </Link>
            </div>
          </Card>

          <ServicesLinkCard />
        </div>

        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs font-semibold flex items-center gap-3">
          <span className="text-base shrink-0">ℹ️</span>
          <p>
            Our team checks your details before your products go live. A service business goes live
            as soon as you list it from Services.
          </p>
        </div>

        <div className="text-center pt-2">
          <Button
            variant="primary"
            size="lg"
            onClick={() => onStartSelling(SELLER_TYPES)}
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
              Four simple steps to get your seller profile live on Buy N Build.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              {
                step: '1',
                title: 'Create Account',
                desc: 'Sign in with your mobile number and the code we text you.',
              },
              {
                step: '2',
                title: 'Complete Verification',
                desc: 'Give your identity, PAN and business address. Add a GSTIN if you have one.',
              },
              {
                step: '3',
                title: 'Wait for Review',
                desc: 'Our team checks your details before your products go live.',
              },
              {
                step: '4',
                title: 'Publish Listings',
                desc: 'Your products go live in the pincodes you chose.',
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
            Why Sell on Buy N Build?
          </h2>
          <p className="text-slate-600 text-sm max-w-lg mx-auto font-medium">
            Built for Indian construction material sellers and real estate agents.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card className="p-6 space-y-3">
            <MarketplaceIcon name="pin" className="h-8 w-8 text-brand-ink" />
            <h3 className="font-heading font-bold text-base text-slate-900">
              Reach Relevant Local Buyers
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed font-medium">
              Connect directly with homebuilders, developers, and project managers in
              the pincodes you serve.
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
              Track customer enquiries and business availability from a single dashboard.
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
                  <span className="text-slate-600 font-extrabold text-lg">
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
                Email our seller support team and we will reply by email.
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
