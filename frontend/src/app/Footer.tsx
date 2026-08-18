import { Link, useLocation } from 'react-router';
import { placeLabel, useSelectedPlace } from '../lib/locationStore';
import { openCookieSettings } from './StorageNotice';

export function Footer() {
  const location = useLocation();
  const selectedCity = placeLabel(useSelectedPlace());
  const pathname = location.pathname;

  // Render Page-Specific Footer Sections
  const renderFooterContent = () => {
    if (pathname.startsWith('/support') || pathname.startsWith('/help')) {
      return (
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8">
          {/* Column 1: Support Categories */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
              Support Categories
            </h4>
            <ul className="space-y-2 text-xs font-semibold text-slate-600">
              <li>
                <Link to="/support" className="hover:text-amber-600 transition-colors">
                  Material Orders &amp; Delivery Freight
                </Link>
              </li>
              <li>
                <Link to="/support" className="hover:text-amber-600 transition-colors">
                  GST Invoicing &amp; Tax Rebates
                </Link>
              </li>
              <li>
                <Link to="/support" className="hover:text-amber-600 transition-colors">
                  Seller &amp; Dealer Gold Verification
                </Link>
              </li>
              <li>
                <Link to="/support" className="hover:text-amber-600 transition-colors">
                  Property Contact Reveal Privacy
                </Link>
              </li>
              <li>
                <Link to="/support" className="hover:text-amber-600 transition-colors">
                  On-Site Batch Sample Inspection
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 2: Popular Help Guides */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
              Popular Help Guides
            </h4>
            <ul className="space-y-2 text-xs font-semibold text-slate-600">
              <li>
                <Link to="/support" className="hover:text-amber-600 transition-colors">
                  Gold Verified Seller Upgrade Guide
                </Link>
              </li>
              <li>
                <Link to="/support" className="hover:text-amber-600 transition-colors">
                  Understanding Bulk Material Discounts
                </Link>
              </li>
              <li>
                <Link to="/support" className="hover:text-amber-600 transition-colors">
                  Troubleshooting KYC Upload Failures
                </Link>
              </li>
              <li>
                <Link to="/support" className="hover:text-amber-600 transition-colors">
                  Real-Time Truck Shipment Tracking
                </Link>
              </li>
              <li>
                <Link to="/support" className="hover:text-amber-600 transition-colors">
                  Locked vs Unlocked Contact Rules
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Contact Channels & SLAs */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
              Direct Contact &amp; SLAs
            </h4>
            <ul className="space-y-2 text-xs font-semibold text-slate-600">
              <li className="flex items-center gap-1.5 text-slate-800 font-bold">
                <span>📞</span> Toll-Free: +91 1800 123 4567
              </li>
              <li className="flex items-center gap-1.5 text-slate-800 font-bold">
                <span>✉️</span> Email: support@buybuild.in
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
        </div>
      );
    }

    if (pathname.startsWith('/properties')) {
      return (
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8">
          {/* Column 1: Popular Property Searches */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
              Popular Property Searches
            </h4>
            <ul className="space-y-2 text-xs font-semibold text-slate-600">
              <li>
                <Link
                  to={`/properties?intent=buy&type=flat`}
                  className="hover:text-amber-600 transition-colors"
                >
                  Flats for Sale in {selectedCity}
                </Link>
              </li>
              <li>
                <Link
                  to={`/properties?intent=rent&type=house`}
                  className="hover:text-amber-600 transition-colors"
                >
                  House for Rent in {selectedCity}
                </Link>
              </li>
              <li>
                <Link
                  to={`/properties?intent=buy&popular=ready_to_move`}
                  className="hover:text-amber-600 transition-colors"
                >
                  Ready to Move Apartments
                </Link>
              </li>
              <li>
                <Link
                  to={`/properties?intent=buy&type=villa`}
                  className="hover:text-amber-600 transition-colors"
                >
                  Luxury Villas in {selectedCity}
                </Link>
              </li>
              <li>
                <Link
                  to={`/properties?intent=buy&type=commercial`}
                  className="hover:text-amber-600 transition-colors"
                >
                  Commercial Space for Sale
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 2: Locality Directory */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
              Top Localities in {selectedCity}
            </h4>
            <ul className="space-y-2 text-xs font-semibold text-slate-600">
              <li>
                <Link
                  to={`/properties?explore=localities`}
                  className="hover:text-amber-600 transition-colors"
                >
                  HITEC City Real Estate
                </Link>
              </li>
              <li>
                <Link
                  to={`/properties?explore=localities`}
                  className="hover:text-amber-600 transition-colors"
                >
                  Gachibowli Apartments
                </Link>
              </li>
              <li>
                <Link
                  to={`/properties?explore=localities`}
                  className="hover:text-amber-600 transition-colors"
                >
                  Kondapur Residential Projects
                </Link>
              </li>
              <li>
                <Link
                  to={`/properties?explore=localities`}
                  className="hover:text-amber-600 transition-colors"
                >
                  Jubilee Hills Luxury Homes
                </Link>
              </li>
              <li>
                <Link
                  to={`/properties?explore=projects`}
                  className="hover:text-amber-600 transition-colors"
                >
                  New Pre-Launch Projects
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Real Estate Services */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
              Real Estate Services
            </h4>
            <ul className="space-y-2 text-xs font-semibold text-slate-600">
              <li>
                <Link
                  to="/services?category=loans"
                  className="hover:text-amber-600 transition-colors"
                >
                  Home Loan Eligibility &amp; Rates
                </Link>
              </li>
              <li>
                <Link
                  to="/services?category=valuation"
                  className="hover:text-amber-600 transition-colors"
                >
                  Property Valuation Report
                </Link>
              </li>
              <li>
                <Link
                  to="/services?category=legal"
                  className="hover:text-amber-600 transition-colors"
                >
                  Legal Advice &amp; Property Verification
                </Link>
              </li>
              <li>
                <Link
                  to="/services?category=agreement"
                  className="hover:text-amber-600 transition-colors"
                >
                  Online Rental Agreement Format
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Seller & Owner Portal */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
              Owners &amp; Agents
            </h4>
            <ul className="space-y-2 text-xs font-semibold text-slate-600">
              <li>
                <Link
                  to="/seller"
                  className="hover:text-amber-600 transition-colors font-bold text-amber-700"
                >
                  Post Free Property Listing
                </Link>
              </li>
              <li>
                <Link
                  to="/services?category=agent"
                  className="hover:text-amber-600 transition-colors"
                >
                  Find Verified Real Estate Agents
                </Link>
              </li>
              <li>
                <Link to="/account" className="hover:text-amber-600 transition-colors">
                  Verified Owner Badge
                </Link>
              </li>
              <li>
                <Link to="/seller" className="hover:text-amber-600 transition-colors">
                  Seller Dashboard &amp; Lead Management
                </Link>
              </li>
            </ul>
          </div>
        </div>
      );
    }

    if (pathname.startsWith('/materials')) {
      return (
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8">
          {/* Column 1: Top Material Categories */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
              Construction Materials
            </h4>
            <ul className="space-y-2 text-xs font-semibold text-slate-600">
              <li>
                <Link
                  to="/materials?category=cement"
                  className="hover:text-amber-600 transition-colors"
                >
                  PPC &amp; OPC Grade Cement
                </Link>
              </li>
              <li>
                <Link
                  to="/materials?category=steel"
                  className="hover:text-amber-600 transition-colors"
                >
                  TMT Rebars &amp; Steel Bars (Fe-550D)
                </Link>
              </li>
              <li>
                <Link
                  to="/materials?category=bricks"
                  className="hover:text-amber-600 transition-colors"
                >
                  Red Bricks &amp; AAC Lightweight Blocks
                </Link>
              </li>
              <li>
                <Link
                  to="/materials?category=aggregates"
                  className="hover:text-amber-600 transition-colors"
                >
                  Coarse Sand &amp; 20mm Aggregates
                </Link>
              </li>
              <li>
                <Link
                  to="/materials?category=electrical"
                  className="hover:text-amber-600 transition-colors"
                >
                  FR Wires &amp; Distribution Boards
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 2: Featured Brands */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
              Top Brand Partners
            </h4>
            <ul className="space-y-2 text-xs font-semibold text-slate-600">
              <li>
                <Link
                  to="/materials?brand=ultratech"
                  className="hover:text-amber-600 transition-colors"
                >
                  UltraTech Cement
                </Link>
              </li>
              <li>
                <Link
                  to="/materials?brand=tata_tiscon"
                  className="hover:text-amber-600 transition-colors"
                >
                  Tata Tiscon TMT
                </Link>
              </li>
              <li>
                <Link
                  to="/materials?brand=jindal"
                  className="hover:text-amber-600 transition-colors"
                >
                  Jindal Panther Steel
                </Link>
              </li>
              <li>
                <Link
                  to="/materials?brand=havells"
                  className="hover:text-amber-600 transition-colors"
                >
                  Havells Electrical Supplies
                </Link>
              </li>
              <li>
                <Link
                  to="/materials?brand=asian_paints"
                  className="hover:text-amber-600 transition-colors"
                >
                  Asian Paints &amp; Primers
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Bulk Supply & Logistics */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
              Bulk Ordering &amp; Delivery
            </h4>
            <ul className="space-y-2 text-xs font-semibold text-slate-600">
              <li>
                <Link to="/materials" className="hover:text-amber-600 transition-colors">
                  Direct Site Freight Delivery
                </Link>
              </li>
              <li>
                <Link to="/account" className="hover:text-amber-600 transition-colors">
                  GST B2B Tax Invoicing
                </Link>
              </li>
              <li>
                <Link to="/materials" className="hover:text-amber-600 transition-colors">
                  Wholesale Bulk Quotation
                </Link>
              </li>
              <li>
                <Link to="/materials" className="hover:text-amber-600 transition-colors">
                  Quality Test Certificates
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Supplier Hub */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
              Material Suppliers
            </h4>
            <ul className="space-y-2 text-xs font-semibold text-slate-600">
              <li>
                <Link
                  to="/seller"
                  className="hover:text-amber-600 transition-colors font-bold text-amber-700"
                >
                  Register as Material Dealer
                </Link>
              </li>
              <li>
                <Link to="/seller" className="hover:text-amber-600 transition-colors">
                  Supplier Dashboard &amp; Inventory
                </Link>
              </li>
              <li>
                <Link to="/seller" className="hover:text-amber-600 transition-colors">
                  Verified Dealer Verification
                </Link>
              </li>
            </ul>
          </div>
        </div>
      );
    }

    if (pathname.startsWith('/services')) {
      return (
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8">
          {/* Column 1: Trade Professionals */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
              Verified Professionals
            </h4>
            <ul className="space-y-2 text-xs font-semibold text-slate-600">
              <li>
                <Link
                  to="/services?category=architects"
                  className="hover:text-amber-600 transition-colors"
                >
                  Licensed Building Architects
                </Link>
              </li>
              <li>
                <Link
                  to="/services?category=engineers"
                  className="hover:text-amber-600 transition-colors"
                >
                  Structural &amp; Civil Engineers
                </Link>
              </li>
              <li>
                <Link
                  to="/services?category=interiors"
                  className="hover:text-amber-600 transition-colors"
                >
                  Interior Designers &amp; Decorators
                </Link>
              </li>
              <li>
                <Link
                  to="/services?category=contractors"
                  className="hover:text-amber-600 transition-colors"
                >
                  Civil Construction Contractors
                </Link>
              </li>
              <li>
                <Link
                  to="/services?category=plumbing"
                  className="hover:text-amber-600 transition-colors"
                >
                  Plumbing &amp; Piping Experts
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 2: Home Build & Renovation */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
              Build &amp; Renovation
            </h4>
            <ul className="space-y-2 text-xs font-semibold text-slate-600">
              <li>
                <Link
                  to="/services?category=interiors"
                  className="hover:text-amber-600 transition-colors"
                >
                  Full Turnkey Interiors
                </Link>
              </li>
              <li>
                <Link
                  to="/services?category=interiors"
                  className="hover:text-amber-600 transition-colors"
                >
                  Modular Kitchen Designers
                </Link>
              </li>
              <li>
                <Link
                  to="/services?category=painting"
                  className="hover:text-amber-600 transition-colors"
                >
                  House Painting Contractors
                </Link>
              </li>
              <li>
                <Link
                  to="/services?category=waterproofing"
                  className="hover:text-amber-600 transition-colors"
                >
                  Roof Waterproofing Experts
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Trust & Verification */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
              Trust &amp; Safety
            </h4>
            <ul className="space-y-2 text-xs font-semibold text-slate-600">
              <li>
                <Link to="/services" className="hover:text-amber-600 transition-colors">
                  KYC Verified Professionals
                </Link>
              </li>
              <li>
                <Link to="/services" className="hover:text-amber-600 transition-colors">
                  Background Checked Tradesmen
                </Link>
              </li>
              <li>
                <Link to="/services" className="hover:text-amber-600 transition-colors">
                  Workmanship Quality Guarantee
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Professional Onboarding */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
              For Trade Professionals
            </h4>
            <ul className="space-y-2 text-xs font-semibold text-slate-600">
              <li>
                <Link
                  to="/seller"
                  className="hover:text-amber-600 transition-colors font-bold text-amber-700"
                >
                  Register as Service Partner
                </Link>
              </li>
              <li>
                <Link to="/seller" className="hover:text-amber-600 transition-colors">
                  Professional Partner Console
                </Link>
              </li>
              <li>
                <Link to="/seller" className="hover:text-amber-600 transition-colors">
                  Architect &amp; Contractor Network
                </Link>
              </li>
            </ul>
          </div>
        </div>
      );
    }

    if (pathname.startsWith('/seller')) {
      return (
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8">
          {/* Column 1: Seller Onboarding */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
              Seller Hub
            </h4>
            <ul className="space-y-2 text-xs font-semibold text-slate-600">
              <li>
                <Link
                  to="/seller"
                  className="hover:text-amber-600 transition-colors font-bold text-amber-700"
                >
                  Post Free Property Listing
                </Link>
              </li>
              <li>
                <Link to="/seller" className="hover:text-amber-600 transition-colors">
                  Material Dealer Onboarding
                </Link>
              </li>
              <li>
                <Link to="/seller" className="hover:text-amber-600 transition-colors">
                  Trade Professional Registration
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 2: Management Tools */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
              Seller Console
            </h4>
            <ul className="space-y-2 text-xs font-semibold text-slate-600">
              <li>
                <Link to="/seller" className="hover:text-amber-600 transition-colors">
                  Lead Management Console
                </Link>
              </li>
              <li>
                <Link to="/account" className="hover:text-amber-600 transition-colors">
                  GST Invoicing &amp; Payouts
                </Link>
              </li>
              <li>
                <Link to="/seller" className="hover:text-amber-600 transition-colors">
                  KYC Verification Center
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Growth & Promotion */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
              Growth &amp; Packages
            </h4>
            <ul className="space-y-2 text-xs font-semibold text-slate-600">
              <li>
                <Link to="/account" className="hover:text-amber-600 transition-colors">
                  Verified Seller Badge
                </Link>
              </li>
              <li>
                <Link to="/account" className="hover:text-amber-600 transition-colors">
                  Featured Property Promotion
                </Link>
              </li>
              <li>
                <Link to="/account" className="hover:text-amber-600 transition-colors">
                  Dedicated Relationship Manager
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Support */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
              Seller Support
            </h4>
            <ul className="space-y-2 text-xs font-semibold text-slate-600">
              <li>
                <span className="text-slate-700 font-bold block">Helpline: +91 1800 123 4567</span>
              </li>
              <li>
                <span className="text-slate-500 block">seller-support@buybuild.in</span>
              </li>
              <li>
                <Link to="/account" className="hover:text-amber-600 transition-colors">
                  Payout &amp; Settlement Terms
                </Link>
              </li>
            </ul>
          </div>
        </div>
      );
    }

    // Default / Homepage Footer
    return (
      <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8">
        {/* Brand */}
        <div className="space-y-3">
          <Link
            to="/"
            className="text-xl font-extrabold font-heading text-brand-ink tracking-tight flex items-center gap-2"
          >
            <span>Buy N Build</span>
          </Link>
          <p className="text-slate-500 font-medium text-xs leading-relaxed">
            India's premier 3-in-1 marketplace combining Property Listings, Construction Materials,
            and Local Services directory.
          </p>
        </div>

        {/* Column 2: Platform */}
        <div className="space-y-3">
          <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
            Marketplaces
          </h4>
          <ul className="space-y-2 text-xs font-semibold text-slate-600">
            <li>
              <Link to="/properties" className="hover:text-amber-600 transition-colors">
                Properties Marketplace
              </Link>
            </li>
            <li>
              <Link to="/materials" className="hover:text-amber-600 transition-colors">
                Materials Marketplace
              </Link>
            </li>
            <li>
              <Link to="/services" className="hover:text-amber-600 transition-colors">
                Local Trade Services
              </Link>
            </li>
            <li>
              <Link to="/seller" className="hover:text-amber-600 transition-colors">
                Become a Seller
              </Link>
            </li>
          </ul>
        </div>

        {/* Column 3: Offers */}
        <div className="space-y-3">
          <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
            Offers &amp; Membership
          </h4>
          <ul className="space-y-2 text-xs font-semibold text-slate-600">
            <li>
              <Link to="/materials" className="hover:text-amber-600 transition-colors">
                Wholesale Deals &amp; Offers
              </Link>
            </li>
            <li>
              <Link to="/account" className="hover:text-amber-600 transition-colors">
                Premium Membership
              </Link>
            </li>
            <li>
              <Link
                to="/services?category=interiors"
                className="hover:text-amber-600 transition-colors"
              >
                Interior Design Packages
              </Link>
            </li>
          </ul>
        </div>

        {/* Column 4: Support */}
        <div className="space-y-3">
          <h4 className="font-bold text-slate-900 text-sm tracking-tight border-b border-slate-200 pb-2">
            Support &amp; Invoicing
          </h4>
          <ul className="space-y-2 text-xs font-semibold text-slate-600">
            <li>
              <Link to="/account" className="hover:text-amber-600 transition-colors">
                GST Tax Invoicing
              </Link>
            </li>
            <li>
              <Link to="/support" className="hover:text-amber-600 transition-colors">
                Help &amp; Customer Support
              </Link>
            </li>
            <li>
              <Link to="/privacy" className="hover:text-amber-600 transition-colors">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link to="/terms" className="hover:text-amber-600 transition-colors">
                Terms of Service
              </Link>
            </li>
          </ul>
        </div>
      </div>
    );
  };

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
            <span>📞</span> Toll-Free: +91 1800 123 4567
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
