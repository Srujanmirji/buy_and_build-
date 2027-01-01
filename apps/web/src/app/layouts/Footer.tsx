import { Link } from 'react-router';
import { openCookieSettings } from '../../shared/components/StorageNotice';
import { FOOTER_COLUMNS } from './footer-links';
import { useMaterialsOrdering } from '../../shared/hooks/use-materials-ordering';
import { usePremium } from '../../shared/api/premium.api';
import { AppearanceControl } from '../../shared/components/AppearanceControl';
import { BrandLogo } from '../../shared/components/BrandLogo';
import { COMPANY_CIN, COMPANY_NAME } from '../../shared/lib/contact-details';

const LEGAL_LINK =
  'text-on-surface-variant hover:text-on-surface transition-colors underline-offset-2 hover:underline';

/**
 * One footer for every page: what the site does, and links that work.
 *
 * Contact details live on /contact and /support, where they can be kept
 * current, rather than repeated here as a promise of 24/7 phone support.
 */
export function Footer() {
  const isPremiumOn = usePremium()?.isEnabled === true;
  const isOrdering = useMaterialsOrdering();

  return (
    <footer className="marketplace-footer">
      <div className="marketplace-container">
        <div className="marketplace-footer-grid">
          <div className="marketplace-footer-brand">
            <BrandLogo />
            <p className="max-w-xs leading-relaxed text-on-surface-variant">
              Property to buy or rent, building materials from local sellers, and trades who work in
              your area.
            </p>
            <AppearanceControl className="mt-3" />
          </div>

          {FOOTER_COLUMNS.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <h2 className="font-heading text-sm font-bold text-on-surface">{column.title}</h2>
              <ul>
                {column.links
                  .filter((link) => (!link.isPremium || isPremiumOn) && (!link.isOrdering || isOrdering))
                  .map((link) => (
                    <li key={link.label}>
                      <Link
                        to={link.to}
                        className="text-on-surface-variant no-underline transition-colors hover:text-on-surface hover:underline underline-offset-2"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="marketplace-footer-bottom">
          <p className="text-on-surface-variant">
            © {new Date().getFullYear()} {COMPANY_NAME} · CIN {COMPANY_CIN}
          </p>
          <nav aria-label="Legal" className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link to="/privacy" className={LEGAL_LINK}>
              Privacy
            </Link>
            <Link to="/terms" className={LEGAL_LINK}>
              Terms
            </Link>
            <Link to="/delete-account" className={LEGAL_LINK}>
              Delete account
            </Link>
            <button
              type="button"
              onClick={openCookieSettings}
              // 44px to tap; the negative margin keeps the row's height.
              className={`${LEGAL_LINK} -my-3 min-h-11 cursor-pointer border-none bg-transparent p-0`}
            >
              Cookie settings
            </button>
          </nav>
        </div>
      </div>
    </footer>
  );
}
