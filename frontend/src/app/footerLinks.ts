/**
 * The footer's link columns, as data.
 *
 * These were 81 hand-written <Link> elements across six route-specific blocks,
 * which is why Footer.tsx ran to 892 lines and why adding one meant finding the
 * right <ul> among twenty-three near-identical ones.
 *
 * `{city}` in a label or title is replaced with the user's selected place at
 * render, so "Flats for Sale in {city}" follows the location picker.
 *
 * Columns that are not links — the contact details and compliance ticks on
 * /support, the brand block on the homepage — stay as markup in the component.
 * Encoding their inline styling as data would cost more than it saves.
 */
export interface FooterLink {
  label: string;
  to: string;
}

export interface FooterColumn {
  title: string;
  links: FooterLink[];
}

/** Keyed by route prefix; `default` is the homepage and anything unmatched. */
export const FOOTER_COLUMNS: Record<string, FooterColumn[]> = {
  '/support': [
    {
      title: 'Support Categories',
      links: [
        { label: 'Material Orders & Delivery Freight', to: '/support' },
        { label: 'GST Invoicing & Tax Rebates', to: '/support' },
        { label: 'Seller & Dealer Gold Verification', to: '/support' },
        { label: 'Property Contact Reveal Privacy', to: '/support' },
        { label: 'On-Site Batch Sample Inspection', to: '/support' },
      ],
    },
    {
      title: 'Popular Help Guides',
      links: [
        { label: 'Gold Verified Seller Upgrade Guide', to: '/support' },
        { label: 'Understanding Bulk Material Discounts', to: '/support' },
        { label: 'Troubleshooting KYC Upload Failures', to: '/support' },
        { label: 'Real-Time Truck Shipment Tracking', to: '/support' },
        { label: 'Locked vs Unlocked Contact Rules', to: '/support' },
      ],
    },
  ],
  '/properties': [
    {
      title: 'Popular Property Searches',
      links: [
        { label: 'Flats for Sale in {city}', to: '/properties?intent=buy&type=flat' },
        { label: 'House for Rent in {city}', to: '/properties?intent=rent&type=house' },
        { label: 'Ready to Move Apartments', to: '/properties?intent=buy&popular=ready_to_move' },
        { label: 'Luxury Villas in {city}', to: '/properties?intent=buy&type=villa' },
        { label: 'Commercial Space for Sale', to: '/properties?intent=buy&type=commercial' },
      ],
    },
    {
      title: 'Top Localities in {city}',
      links: [
        { label: 'HITEC City Real Estate', to: '/properties?explore=localities' },
        { label: 'Gachibowli Apartments', to: '/properties?explore=localities' },
        { label: 'Kondapur Residential Projects', to: '/properties?explore=localities' },
        { label: 'Jubilee Hills Luxury Homes', to: '/properties?explore=localities' },
        { label: 'New Pre-Launch Projects', to: '/properties?explore=projects' },
      ],
    },
    {
      title: 'Real Estate Services',
      links: [
        { label: 'Home Loan Eligibility & Rates', to: '/services?category=loans' },
        { label: 'Property Valuation Report', to: '/services?category=valuation' },
        { label: 'Legal Advice & Property Verification', to: '/services?category=legal' },
        { label: 'Online Rental Agreement Format', to: '/services?category=agreement' },
      ],
    },
    {
      title: 'Owners & Agents',
      links: [
        { label: 'Post Free Property Listing', to: '/seller' },
        { label: 'Find Verified Real Estate Agents', to: '/services?category=agent' },
        { label: 'Verified Owner Badge', to: '/account' },
        { label: 'Seller Dashboard & Lead Management', to: '/seller' },
      ],
    },
  ],
  '/materials': [
    {
      title: 'Construction Materials',
      links: [
        { label: 'PPC & OPC Grade Cement', to: '/materials?category=cement' },
        { label: 'TMT Rebars & Steel Bars (Fe-550D)', to: '/materials?category=steel' },
        { label: 'Red Bricks & AAC Lightweight Blocks', to: '/materials?category=bricks' },
        { label: 'Coarse Sand & 20mm Aggregates', to: '/materials?category=aggregates' },
        { label: 'FR Wires & Distribution Boards', to: '/materials?category=electrical' },
      ],
    },
    {
      title: 'Top Brand Partners',
      links: [
        { label: 'UltraTech Cement', to: '/materials?brand=ultratech' },
        { label: 'Tata Tiscon TMT', to: '/materials?brand=tata_tiscon' },
        { label: 'Jindal Panther Steel', to: '/materials?brand=jindal' },
        { label: 'Havells Electrical Supplies', to: '/materials?brand=havells' },
        { label: 'Asian Paints & Primers', to: '/materials?brand=asian_paints' },
      ],
    },
    {
      title: 'Bulk Ordering & Delivery',
      links: [
        { label: 'Direct Site Freight Delivery', to: '/materials' },
        { label: 'GST B2B Tax Invoicing', to: '/account' },
        { label: 'Wholesale Bulk Quotation', to: '/materials' },
        { label: 'Quality Test Certificates', to: '/materials' },
      ],
    },
    {
      title: 'Material Suppliers',
      links: [
        { label: 'Register as Material Dealer', to: '/seller' },
        { label: 'Supplier Dashboard & Inventory', to: '/seller' },
        { label: 'Verified Dealer Verification', to: '/seller' },
      ],
    },
  ],
  '/services': [
    {
      title: 'Verified Professionals',
      links: [
        { label: 'Licensed Building Architects', to: '/services?category=architects' },
        { label: 'Structural & Civil Engineers', to: '/services?category=engineers' },
        { label: 'Interior Designers & Decorators', to: '/services?category=interiors' },
        { label: 'Civil Construction Contractors', to: '/services?category=contractors' },
        { label: 'Plumbing & Piping Experts', to: '/services?category=plumbing' },
      ],
    },
    {
      title: 'Build & Renovation',
      links: [
        { label: 'Full Turnkey Interiors', to: '/services?category=interiors' },
        { label: 'Modular Kitchen Designers', to: '/services?category=interiors' },
        { label: 'House Painting Contractors', to: '/services?category=painting' },
        { label: 'Roof Waterproofing Experts', to: '/services?category=waterproofing' },
      ],
    },
    {
      title: 'Trust & Safety',
      links: [
        { label: 'KYC Verified Professionals', to: '/services' },
        { label: 'Background Checked Tradesmen', to: '/services' },
        { label: 'Workmanship Quality Guarantee', to: '/services' },
      ],
    },
    {
      title: 'For Trade Professionals',
      links: [
        { label: 'Register as Service Partner', to: '/seller' },
        { label: 'Professional Partner Console', to: '/seller' },
        { label: 'Architect & Contractor Network', to: '/seller' },
      ],
    },
  ],
  '/seller': [
    {
      title: 'Seller Hub',
      links: [
        { label: 'Post Free Property Listing', to: '/seller' },
        { label: 'Material Dealer Onboarding', to: '/seller' },
        { label: 'Trade Professional Registration', to: '/seller' },
      ],
    },
    {
      title: 'Seller Console',
      links: [
        { label: 'Lead Management Console', to: '/seller' },
        { label: 'GST Invoicing & Payouts', to: '/account' },
        { label: 'KYC Verification Center', to: '/seller' },
      ],
    },
    {
      title: 'Growth & Packages',
      links: [
        { label: 'Verified Seller Badge', to: '/account' },
        { label: 'Featured Property Promotion', to: '/account' },
        { label: 'Dedicated Relationship Manager', to: '/account' },
      ],
    },
    {
      title: 'Seller Support',
      links: [
        { label: 'Payout & Settlement Terms', to: '/account' },
      ],
    },
  ],
  'default': [
    {
      title: 'Marketplaces',
      links: [
        { label: 'Properties Marketplace', to: '/properties' },
        { label: 'Materials Marketplace', to: '/materials' },
        { label: 'Local Trade Services', to: '/services' },
        { label: 'Become a Seller', to: '/seller' },
      ],
    },
    {
      title: 'Offers & Membership',
      links: [
        { label: 'Wholesale Deals & Offers', to: '/materials' },
        { label: 'Premium Membership', to: '/account' },
        { label: 'Interior Design Packages', to: '/services?category=interiors' },
      ],
    },
    {
      title: 'Support & Invoicing',
      links: [
        { label: 'GST Tax Invoicing', to: '/account' },
        { label: 'Help & Customer Support', to: '/support' },
        { label: 'Privacy Policy', to: '/privacy' },
        { label: 'Terms of Service', to: '/terms' },
      ],
    },
  ],
};
