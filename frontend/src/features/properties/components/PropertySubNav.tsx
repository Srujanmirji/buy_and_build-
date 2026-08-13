import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { getStoredCity } from '../../../lib/locationStore';

interface DropdownColumn {
  title: string;
  links: { label: string; href: string }[];
}

interface NavTab {
  id: string;
  label: string;
  badge?: string;
  columns: DropdownColumn[];
}

export function PropertySubNav() {
  const [selectedCity, setSelectedCity] = useState(getStoredCity());
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const handleLocationEvent = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      if (customEvent.detail) {
        setSelectedCity(customEvent.detail);
      }
    };
    window.addEventListener('buybuild:location-changed', handleLocationEvent);
    return () => {
      window.removeEventListener('buybuild:location-changed', handleLocationEvent);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    };
  }, []);

  const openTab = useCallback((id: string) => {
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    setActiveTab(id);
  }, []);

  const closeTab = useCallback(() => {
    closeTimeoutRef.current = setTimeout(() => {
      setActiveTab(null);
    }, 150);
  }, []);

  const city = selectedCity;

  const tabs: NavTab[] = [
    {
      id: 'buy',
      label: 'Buy',
      columns: [
        {
          title: 'Popular Choices',
          links: [
            { label: 'Ready to Move', href: '/properties?type=buy&filter=ready-to-move' },
            { label: 'Owner Properties', href: '/properties?type=buy&filter=owner' },
            { label: 'Budget Homes', href: '/properties?type=buy&filter=budget' },
            { label: 'Premium Homes', href: '/properties?type=buy&filter=premium' },
            { label: 'New Projects', href: '/properties?type=buy&filter=new-projects' },
          ],
        },
        {
          title: 'Property Types',
          links: [
            { label: `Flats in ${city}`, href: `/properties?type=buy&filter=flats&city=${city}` },
            {
              label: `House for sale in ${city}`,
              href: `/properties?type=buy&filter=houses&city=${city}`,
            },
            { label: `Villa in ${city}`, href: `/properties?type=buy&filter=villas&city=${city}` },
            { label: `Plot in ${city}`, href: `/properties?type=buy&filter=plots&city=${city}` },
            {
              label: `Office Space in ${city}`,
              href: `/properties?type=buy&filter=office&city=${city}`,
            },
            {
              label: `Commercial Space in ${city}`,
              href: `/properties?type=buy&filter=commercial&city=${city}`,
            },
          ],
        },
        {
          title: 'Budget',
          links: [
            { label: 'Under ₹50 Lac', href: '/properties?type=buy&budget=under-50l' },
            { label: '₹50 Lac – ₹1 Cr', href: '/properties?type=buy&budget=50l-1cr' },
            { label: '₹1 Cr – ₹1.5 Cr', href: '/properties?type=buy&budget=1cr-1.5cr' },
            { label: 'Above ₹1.5 Cr', href: '/properties?type=buy&budget=above-1.5cr' },
          ],
        },
        {
          title: 'Explore',
          links: [
            { label: `Localities in ${city}`, href: `/properties?explore=localities&city=${city}` },
            { label: `Projects in ${city}`, href: `/properties?explore=projects&city=${city}` },
            { label: 'Find an Agent', href: '/properties?explore=agents' },
            {
              label: `Home Interiors in ${city}`,
              href: `/services?category=interiors&city=${city}`,
            },
          ],
        },
        {
          title: 'Buying Tools',
          links: [
            { label: 'PropWorth', href: '/properties?tool=propworth' },
            { label: 'Rates & Trends', href: '/properties?tool=rates-trends' },
            { label: 'Buy vs Rent', href: '/properties?tool=buy-vs-rent' },
            { label: 'Tips and Guides', href: '/properties?tool=guides' },
          ],
        },
      ],
    },
    {
      id: 'rent',
      label: 'Rent',
      columns: [
        {
          title: 'Popular Choices',
          links: [
            { label: 'Owner Properties', href: '/properties?type=rent&filter=owner' },
            { label: 'Verified Properties', href: '/properties?type=rent&filter=verified' },
            { label: 'Furnished Homes', href: '/properties?type=rent&filter=furnished' },
            { label: 'Bachelor Friendly', href: '/properties?type=rent&filter=bachelor' },
            { label: 'Immediately Available', href: '/properties?type=rent&filter=immediate' },
          ],
        },
        {
          title: 'Property Types',
          links: [
            {
              label: `Flat for rent in ${city}`,
              href: `/properties?type=rent&filter=flats&city=${city}`,
            },
            {
              label: `House for rent in ${city}`,
              href: `/properties?type=rent&filter=houses&city=${city}`,
            },
            {
              label: `Villa for rent in ${city}`,
              href: `/properties?type=rent&filter=villas&city=${city}`,
            },
            { label: `PG in ${city}`, href: `/properties?type=rent&filter=pg&city=${city}` },
            {
              label: `Office Space in ${city}`,
              href: `/properties?type=rent&filter=office&city=${city}`,
            },
            {
              label: `Commercial Space in ${city}`,
              href: `/properties?type=rent&filter=commercial&city=${city}`,
            },
          ],
        },
        {
          title: 'Budget',
          links: [
            { label: 'Under ₹10,000', href: '/properties?type=rent&budget=under-10k' },
            { label: '₹10,000 – ₹15,000', href: '/properties?type=rent&budget=10k-15k' },
            { label: '₹15,000 – ₹25,000', href: '/properties?type=rent&budget=15k-25k' },
            { label: 'Above ₹25,000', href: '/properties?type=rent&budget=above-25k' },
          ],
        },
        {
          title: 'Explore',
          links: [
            { label: 'Localities', href: `/properties?type=rent&explore=localities&city=${city}` },
            { label: 'Buy vs Rent', href: '/properties?tool=buy-vs-rent' },
            { label: 'Find an Agent', href: '/properties?explore=agents' },
            { label: 'Share Requirement', href: '/properties?explore=share-requirement' },
          ],
        },
      ],
    },
    {
      id: 'sell',
      label: 'Sell',
      columns: [
        {
          title: 'For Owner',
          links: [
            { label: 'Post Property', href: '/seller' },
            { label: 'My Dashboard', href: '/account' },
          ],
        },
        {
          title: 'For Agent & Builder',
          links: [
            { label: 'My Dashboard', href: '/account' },
            { label: 'Developer Lounge', href: '/seller?tab=developer' },
            { label: 'Sales Enquiry', href: '/seller?tab=enquiry' },
          ],
        },
        {
          title: 'Selling Tools',
          links: [
            { label: 'Property Valuation', href: '/properties?tool=propworth' },
            { label: 'Find an Agent', href: '/properties?explore=agents' },
            { label: 'Rates & Trends', href: '/properties?tool=rates-trends' },
            { label: 'PropWorth', href: '/properties?tool=propworth' },
          ],
        },
      ],
    },
    {
      id: 'help',
      label: 'Help',
      columns: [
        {
          title: 'Support',
          links: [
            { label: 'Help Center', href: '/help' },
            { label: 'Sales Enquiry', href: '/seller?tab=enquiry' },
            { label: 'Chat with Us', href: '/help?chat=true' },
          ],
        },
      ],
    },
  ];

  return (
    <div className="bg-white border-b border-slate-200 sticky top-16 z-40 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        <nav className="flex items-center justify-center gap-0" aria-label="Property Navigation">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <div
                key={tab.id}
                className="relative"
                onMouseEnter={() => openTab(tab.id)}
                onMouseLeave={closeTab}
              >
                <button
                  type="button"
                  className={`flex items-center gap-1 px-5 py-3 text-sm font-semibold transition-all cursor-pointer border-b-2 ${
                    isActive
                      ? 'text-amber-600 border-amber-500 bg-amber-50/50'
                      : 'text-slate-600 border-transparent hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10px] transition-transform ${isActive ? 'rotate-180' : ''}`}
                  >
                    ▾
                  </span>
                  {tab.badge && (
                    <span className="bg-amber-400 text-brand-ink text-[9px] font-black px-1.5 py-0.5 rounded-full ml-1">
                      {tab.badge}
                    </span>
                  )}
                </button>

                {/* Dropdown Panel */}
                {isActive && (
                  <div className="absolute top-full left-0 pt-0 z-50">
                    <div className="bg-white rounded-b-xl shadow-2xl border border-t-0 border-slate-200 p-6 flex gap-10 w-max max-w-[85vw]">
                      {tab.columns.map((col) => (
                        <div key={col.title} className="space-y-3 min-w-[150px]">
                          <h4 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
                            {col.title}
                          </h4>
                          <ul className="space-y-2">
                            {col.links.map((link) => (
                              <li key={link.href + link.label}>
                                <Link
                                  to={link.href}
                                  onClick={() => setActiveTab(null)}
                                  className="text-sm font-medium text-slate-500 hover:text-brand-ink transition-colors block py-0.5 no-underline whitespace-nowrap"
                                >
                                  {link.label}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
