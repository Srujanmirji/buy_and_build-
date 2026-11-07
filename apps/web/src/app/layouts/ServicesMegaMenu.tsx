import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router';

interface ServicesMegaMenuProps {
  selectedCity: string;
  isOpen: boolean;
  onClose: () => void;
  triggerRef?: RefObject<HTMLButtonElement | null>;
}

type TabType = 'hire' | 'experts' | 'business' | 'help';

interface MenuColumn {
  heading: string;
  links: { label: string; to: string; strong?: boolean }[];
}

/** Every link is a filter the directory already understands, so it lands on real results. */
const hire = (category: string) => `/services?category=${category}`;
const expert = (type: string) => `/services/experts?type=${encodeURIComponent(type)}`;

function columnsFor(tab: TabType, city: string): MenuColumn[] {
  switch (tab) {
    case 'hire':
      return [
        {
          heading: 'Construction',
          links: [
            { label: 'Civil contractors', to: hire('contractors') },
            { label: 'Masons', to: hire('masonry') },
            { label: 'Builders', to: hire('builders') },
            { label: 'Borewell drilling', to: hire('borewell_drilling_services') },
            { label: 'Waterproofing', to: hire('waterproofing') },
          ],
        },
        {
          heading: 'Home Repairs',
          links: [
            { label: 'Electricians', to: hire('electricians') },
            { label: 'Plumbers', to: hire('plumbers') },
            { label: 'Carpenters', to: hire('carpenters') },
            { label: 'Painters', to: hire('painting') },
            { label: 'AC repair', to: hire('ac') },
          ],
        },
        {
          heading: 'Interiors',
          links: [
            { label: 'Interior contractors', to: hire('interiors') },
            { label: 'Modular kitchen', to: hire('all_modular_kitchen_services') },
            { label: 'False ceiling', to: hire('false_ceiling') },
            { label: 'Tile setters', to: hire('flooring') },
          ],
        },
        {
          heading: 'Home Services',
          links: [
            { label: 'Cleaning', to: hire('cleaning') },
            { label: 'Pest control', to: hire('pest_control') },
            { label: 'Packers & movers', to: hire('all_packers_and_movers') },
            { label: 'CCTV installation', to: hire('cctv') },
            { label: 'Solar installation', to: hire('solar') },
          ],
        },
        {
          heading: 'Explore',
          links: [
            { label: `All services in ${city}`, to: '/services' },
            { label: 'Rated 4★ & above', to: '/services?rating=4' },
            { label: 'Highest rated first', to: '/services?sort=rating' },
          ],
        },
      ];
    case 'experts':
      return [
        {
          heading: 'Project Type',
          links: [
            { label: 'Residential', to: expert('Residential') },
            { label: 'Commercial', to: expert('Commercial') },
            { label: 'Turnkey projects', to: expert('Turnkey Construction Projects') },
          ],
        },
        {
          heading: 'Specialists',
          links: [
            { label: 'Interior design', to: expert('Residential Interior Design') },
            { label: 'Vastu', to: expert('Vastu') },
            { label: 'Sustainable building', to: expert('Sustainable') },
          ],
        },
        {
          heading: 'Explore',
          links: [{ label: `All experts in ${city}`, to: '/services/experts' }],
        },
      ];
    case 'business':
      return [
        {
          heading: 'Get Listed',
          links: [
            { label: 'List your business free', to: '/services/list-your-business', strong: true },
            {
              label: 'Join as an expert',
              to: '/services/list-your-business?category=expert_advisory',
            },
          ],
        },
        {
          heading: 'Grow',
          links: [
            { label: 'Get BnB Assured', to: '/account' },
            { label: 'Your business account', to: '/account' },
          ],
        },
      ];
    case 'help':
      return [
        {
          heading: 'Hiring',
          links: [
            { label: 'How Buy N Build connects you', to: '/about' },
            { label: 'Help and support', to: '/support' },
          ],
        },
        {
          heading: 'Contact',
          links: [{ label: 'Contact us', to: '/contact' }],
        },
      ];
  }
}

const tabs: { key: TabType; label: string }[] = [
  { key: 'hire', label: 'Hire' },
  { key: 'experts', label: 'Experts' },
  { key: 'business', label: 'For Business' },
  { key: 'help', label: 'Help' },
];

export function ServicesMegaMenu({
  selectedCity,
  isOpen,
  onClose,
  triggerRef,
}: ServicesMegaMenuProps) {
  const [activeTab, setActiveTab] = useState<TabType>('hire');
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target as Node) &&
        !triggerRef?.current?.contains(event.target as Node)
      ) {
        onClose();
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, triggerRef]);

  if (!isOpen) return null;

  const columns = columnsFor(activeTab, selectedCity);
  const wide = activeTab === 'hire';

  return (
    <div
      ref={menuRef}
      className="absolute top-full left-0 right-0 w-full bg-white border-b border-slate-200 shadow-xl z-50 transition duration-200 animate-in fade-in slide-in-from-top-2"
    >
      <div className="max-w-7xl mx-auto px-6 py-4">
        <div className="flex items-center gap-4 border-b border-slate-100 pb-3 mb-6 overflow-x-auto scrollbar-none">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onMouseEnter={() => setActiveTab(tab.key)}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-t-lg text-sm font-extrabold transition cursor-pointer ${
                  isActive
                    ? 'bg-amber-50/60 text-amber-700 shadow-sm'
                    : 'text-slate-700 hover:text-amber-600 hover:bg-slate-50'
                }`}
              >
                <span>{tab.label}</span>
                <span className="text-xs">{isActive ? '▴' : '▾'}</span>
              </button>
            );
          })}
        </div>

        <div
          className={
            wide
              ? 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-8'
              : 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-8 max-w-4xl'
          }
        >
          {columns.map((column) => (
            <div key={column.heading}>
              <h4 className="font-bold text-slate-900 text-sm mb-3 border-b border-slate-100 pb-1.5">
                {column.heading}
              </h4>
              <ul className="space-y-2 text-xs">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      to={link.to}
                      onClick={onClose}
                      className={`block text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition text-left w-full${
                        link.strong ? ' font-bold' : ''
                      }`}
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
    </div>
  );
}
