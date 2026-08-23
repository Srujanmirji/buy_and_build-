import { Link, useLocation } from 'react-router';
import { placeLabel, useSelectedPlace } from '../lib/locationStore';
import { openCookieSettings } from './StorageNotice';
import { FOOTER_COLUMNS, type FooterColumn } from './footerLinks';
import { usePremium } from '../lib/premium.client';
import { SUPPORT_EMAIL, SUPPORT_PHONE } from '../lib/contactDetails';

const GRID = 'max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8';
const HEADING = 'font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2';
const LIST = 'space-y-2 text-xs font-semibold text-slate-600';

/** One column of links. Twenty-three of these were written out by hand. */
function LinkColumn({ column, city }: { column: FooterColumn; city: string }) {
  return (
    <div className="space-y-3">
      <h4 className={HEADING}>{column.title.replace('{city}', city)}</h4>
      <ul className={LIST}>
        {column.links.map((link) => (
          <li key={`${link.to}-${link.label}`}>
            <Link to={link.to} className="hover:text-amber-600 transition-colors">
              {link.label.replace('{city}', city)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The membership link is dropped when membership is switched off, rather than
 * left pointing at an offer that is no longer being made.
 */
function withoutMembership(column: FooterColumn): FooterColumn {
  const links = column.links.filter((link) => link.label !== 'Premium Membership');
  return links.length === column.links.length ? column : { ...column, links };
}

export function Footer() {
  const isPremiumOn = usePremium()?.isEnabled === true;
  const location = useLocation();
  const city = placeLabel(useSelectedPlace());
  const pathname = location.pathname;

  /**
   * Which set of columns this route shows.
   *
   * /help shares /support's columns, which is the one alias the old chain of
   * if-statements encoded.
   */
  const routeKey =
    pathname.startsWith('/support') || pathname.startsWith('/help')
      ? '/support'
      : (['/properties', '/materials', '/services', '/seller'].find((prefix) =>
          pathname.startsWith(prefix),
        ) ?? 'default');

  const renderFooterContent = () => (
    <div className={GRID}>
      {/*
        The brand block sits first on the homepage footer only. It is not a
        column of links, which is why it is markup rather than data — and why
        it went missing on the first pass at this refactor.
      */}
      {routeKey === 'default' && (
        <div className="space-y-3">
          <Link
            to="/"
            className="text-xl font-extrabold font-heading text-brand-ink tracking-tight flex items-center gap-2"
          >
            <span>Buy N Build</span>
          </Link>
          <p className="text-slate-500 font-medium text-xs leading-relaxed">
            India&apos;s premier 3-in-1 marketplace combining Property Listings, Construction
            Materials, and Local Services directory.
          </p>
        </div>
      )}

      {(FOOTER_COLUMNS[routeKey] ?? FOOTER_COLUMNS.default).map((column) => (
        <LinkColumn
          key={column.title}
          column={isPremiumOn ? column : withoutMembership(column)}
          city={city}
        />
      ))}

      {/*
        Kept as markup: these are contact details and compliance ticks with
        their own inline styling, not a list of links. Encoding that styling as
        data would cost more than it saves.
      */}
      {routeKey === '/support' && (
        <>
            {/* Column 3: Contact Channels & SLAs */}
            <div className="space-y-3">
              <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
                Direct Contact &amp; SLAs
              </h4>
              <ul className="space-y-2 text-xs font-semibold text-slate-600">
                <li className="flex items-center gap-1.5 text-slate-800 font-bold">
                  <span>📞</span> Toll-Free: {SUPPORT_PHONE}
                </li>
                <li className="flex items-center gap-1.5 text-slate-800 font-bold">
                  <span>✉️</span> Email: {SUPPORT_EMAIL}
                </li>
                <li className="text-slate-500 font-medium">⚡ Avg. Ticket Response: &lt; 2 Hours</li>
                <li className="text-slate-500 font-medium">🕒 Phone Support: 24/7 All-India</li>
              </ul>
            </div>

            {/* Column 4: Trust & Compliance */}
            <div className="space-y-3">
              <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
                Trust &amp; Compliance
              </h4>
              <ul className="space-y-2 text-xs font-semibold text-slate-600">
                <li>
                  <span className="text-emerald-700 font-bold">✓ Verified Seller</span> Trust
                  Guarantee
                </li>
                <li>
                  <span className="text-emerald-700 font-bold">✓ NABL</span> Certified Material
                  Testing
                </li>
                <li>
                  <span className="text-emerald-700 font-bold">✓ Reviewed</span> Listing Documents
                </li>
                <li>
                  <span className="text-emerald-700 font-bold">✓ 100% Secure</span> GST Invoicing
                </li>
              </ul>
            </div>
        </>
      )}
    </div>
  );

  return (
    <footer className="bg-slate-50 border-t border-slate-200 mt-auto py-12 px-4 sm:px-6 lg:px-8 text-slate-600 text-xs">
      {/* 24/7 Support & Help Center Banner across ALL pages */}
      <div className="max-w-7xl mx-auto mb-10 p-6 bg-gradient-to-r from-brand-ink via-teal-900 to-slate-950 rounded-2xl text-white shadow-md flex flex-col md:flex-row items-center justify-between gap-6 border border-emerald-950">
        <div className="space-y-1 text-center md:text-left">
          <div className="flex items-center justify-center md:justify-start gap-2">
            <span className="bg-emerald-800 text-emerald-200 font-bold text-[10px] uppercase px-2.5 py-0.5 rounded-full border border-emerald-700">
              24/7 BUY N BUILD HELP DESK
            </span>
            <span className="text-emerald-300 text-xs font-semibold">⚡ SLA: &lt; 2 Hours</span>
          </div>
          <h3 className="font-heading font-black text-lg md:text-xl">
            Need Support with Properties, Materials, or Services?
          </h3>
          <p className="text-emerald-100/80 text-xs max-w-xl">
            Our support desk is online 24/7 to resolve order queries, verify listings, and issue GST
            tax invoices.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0 w-full md:w-auto">
          <div className="flex items-center gap-2 bg-emerald-950/60 px-4 py-2.5 rounded-xl border border-emerald-700/60 text-xs font-bold w-full sm:w-auto justify-center">
            <span>📞</span> Toll-Free: {SUPPORT_PHONE}
          </div>
          <Link
            to="/support"
            className="bg-amber-500 hover:bg-amber-600 text-brand-ink text-xs font-black px-5 py-2.5 rounded-xl transition-all shadow-sm whitespace-nowrap cursor-pointer hover:scale-102 w-full sm:w-auto text-center"
          >
            Visit Support &amp; Help Center →
          </Link>
        </div>
      </div>

      {renderFooterContent()}
      <div className="max-w-7xl mx-auto border-t border-slate-200/80 mt-10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <p className="text-slate-400 font-medium text-xs">
          © {new Date().getFullYear()} Buy N Build. All rights reserved.
        </p>
        <nav
          aria-label="Legal and company"
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-semibold text-slate-500"
        >
          <Link to="/about" className="hover:text-slate-900 transition-colors">
            About Us
          </Link>
          <span aria-hidden="true">•</span>
          <Link to="/contact" className="hover:text-slate-900 transition-colors">
            Contact
          </Link>
          <span aria-hidden="true">•</span>
          <Link to="/support" className="hover:text-slate-900 transition-colors">
            Support
          </Link>
          <span aria-hidden="true">•</span>
          <Link to="/privacy" className="hover:text-slate-900 transition-colors">
            Privacy Policy
          </Link>
          <span aria-hidden="true">•</span>
          <Link to="/terms" className="hover:text-slate-900 transition-colors">
            Terms of Service
          </Link>
          <span aria-hidden="true">•</span>
          <button
            type="button"
            onClick={openCookieSettings}
            className="cursor-pointer hover:text-slate-900 transition-colors"
          >
            Cookie settings
          </button>
        </nav>
      </div>
    </footer>
  );
}
