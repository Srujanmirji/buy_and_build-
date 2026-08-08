import { Link } from 'react-router';

export function Footer() {
  return (
    <footer className="bg-slate-50 border-t border-slate-200 mt-auto py-12 px-4 sm:px-6 lg:px-8 text-slate-600 text-xs">
      <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-8">
        {/* Brand */}
        <div className="space-y-3">
          <Link
            to="/"
            className="text-xl font-extrabold font-heading text-[#053A35] tracking-tight flex items-center gap-2"
          >
            <span>Buy N Build</span>
          </Link>
          <p className="text-slate-400 font-medium text-xs">
            © 2024 Buy N Build. All rights reserved.
          </p>
        </div>

        {/* Column 2: Platform */}
        <div className="space-y-3">
          <h4 className="font-bold text-slate-900 text-sm tracking-tight">Platform</h4>
          <ul className="space-y-2 text-xs font-semibold text-slate-600">
            <li>
              <Link to="/materials" className="hover:text-slate-900 transition-colors">
                Materials Marketplace
              </Link>
            </li>
            <li>
              <Link to="/properties" className="hover:text-slate-900 transition-colors">
                Property Listings
              </Link>
            </li>
            <li>
              <Link to="/services" className="hover:text-slate-900 transition-colors">
                Local Services
              </Link>
            </li>
          </ul>
        </div>

        {/* Column 3: Offers */}
        <div className="space-y-3">
          <h4 className="font-bold text-slate-900 text-sm tracking-tight">Offers</h4>
          <ul className="space-y-2 text-xs font-semibold text-slate-600">
            <li>
              <Link to="/materials" className="hover:text-slate-900 transition-colors">
                Deals &amp; Offers
              </Link>
            </li>
            <li>
              <Link to="/account" className="hover:text-slate-900 transition-colors">
                Premium Membership
              </Link>
            </li>
          </ul>
        </div>

        {/* Column 4: Support */}
        <div className="space-y-3">
          <h4 className="font-bold text-slate-900 text-sm tracking-tight">Support</h4>
          <ul className="space-y-2 text-xs font-semibold text-slate-600">
            <li>
              <Link to="/account" className="hover:text-slate-900 transition-colors">
                GST Invoicing
              </Link>
            </li>
            <li>
              <Link to="/account" className="hover:text-slate-900 transition-colors">
                Contact Support
              </Link>
            </li>
            <li>
              <Link to="/account" className="hover:text-slate-900 transition-colors">
                Privacy Policy
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
