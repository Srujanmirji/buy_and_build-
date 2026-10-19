import { useState, useRef, useEffect, type RefObject } from 'react';
import { useNavigate } from 'react-router';

interface PropertiesMegaMenuProps {
  selectedCity: string;
  isOpen: boolean;
  onClose: () => void;
  triggerRef?: RefObject<HTMLButtonElement | null>;
}

type TabType = 'buy' | 'rent' | 'sell' | 'help';

export function PropertiesMegaMenu({
  selectedCity,
  isOpen,
  onClose,
  triggerRef,
}: PropertiesMegaMenuProps) {
  const [activeTab, setActiveTab] = useState<TabType>('buy');
  const menuRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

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
      if (event.key === 'Escape') {
        onClose();
      }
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

  const handleItemClick = (path: string) => {
    navigate(path);
    onClose();
  };

  const tabs: { key: TabType; label: string }[] = [
    { key: 'buy', label: 'Buy' },
    { key: 'rent', label: 'Rent' },
    { key: 'sell', label: 'Sell' },
    { key: 'help', label: 'Help' },
  ];

  return (
    <div
      ref={menuRef}
      className="absolute top-full left-0 right-0 w-full bg-white border-b border-slate-200 shadow-xl z-50 transition-all duration-200 animate-in fade-in slide-in-from-top-2"
    >
      <div className="max-w-7xl mx-auto px-6 py-4">
        {/* Interactive Hover Sub-Navigation Tabs Bar */}
        <div className="flex items-center gap-4 border-b border-slate-100 pb-3 mb-6 overflow-x-auto scrollbar-none">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onMouseEnter={() => setActiveTab(tab.key)}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-t-lg text-sm font-extrabold transition-all cursor-pointer ${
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

        {/* Tab Contents */}
        {activeTab === 'buy' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-8">
            {/* Popular Choices */}
            <div>
              <h4 className="font-bold text-slate-900 text-sm mb-3 border-b border-slate-100 pb-1.5">
                Popular Choices
              </h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?intent=buy&popular=ready_to_move')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Ready to Move
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?intent=buy&popular=owner')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Owner Properties
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?intent=buy&popular=budget')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Budget Homes
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?intent=buy&popular=premium')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Premium Homes
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?intent=buy&popular=new_projects')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    New Projects
                  </button>
                </li>
              </ul>
            </div>

            {/* Property Types */}
            <div>
              <h4 className="font-bold text-slate-900 text-sm mb-3 border-b border-slate-100 pb-1.5">
                Property Types
              </h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick(`/properties?intent=buy&type=flat`)}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Flats in {selectedCity}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick(`/properties?intent=buy&type=house`)}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    House for sale in {selectedCity}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick(`/properties?intent=buy&type=villa`)}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Villa in {selectedCity}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick(`/properties?intent=buy&type=plot`)}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Plot in {selectedCity}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick(`/properties?intent=buy&type=office`)}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Office Space in {selectedCity}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick(`/properties?intent=buy&type=commercial`)}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Commercial Space in {selectedCity}
                  </button>
                </li>
              </ul>
            </div>

            {/* Budget */}
            <div>
              <h4 className="font-bold text-slate-900 text-sm mb-3 border-b border-slate-100 pb-1.5">
                Budget
              </h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?intent=buy&maxPrice=500000000')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Under ₹50 Lac
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      handleItemClick(
                        '/properties?intent=buy&minPrice=500000000&maxPrice=1000000000',
                      )
                    }
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    ₹50 Lac – ₹1 Cr
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      handleItemClick(
                        '/properties?intent=buy&minPrice=1000000000&maxPrice=1500000000',
                      )
                    }
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    ₹1 Cr – ₹1.5 Cr
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?intent=buy&minPrice=1500000000')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Above ₹1.5 Cr
                  </button>
                </li>
              </ul>
            </div>

            {/* Explore */}
            <div>
              <h4 className="font-bold text-slate-900 text-sm mb-3 border-b border-slate-100 pb-1.5">
                Explore
              </h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?explore=localities')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Localities in {selectedCity}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?explore=projects')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Projects in {selectedCity}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/services?category=agent')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Find an Agent
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/services?category=interiors')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Home Interiors in {selectedCity}
                  </button>
                </li>
              </ul>
            </div>

            {/* Buying Tools */}
            <div>
              <h4 className="font-bold text-slate-900 text-sm mb-3 border-b border-slate-100 pb-1.5">
                Buying Tools
              </h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/services?category=loans')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Home Loan Calculator
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/services?category=legal')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Property Legal Advice
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/services?category=valuation')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Valuation Report
                  </button>
                </li>
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'rent' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-8">
            {/* Popular Choices */}
            <div>
              <h4 className="font-bold text-slate-900 text-sm mb-3 border-b border-slate-100 pb-1.5">
                Popular Choices
              </h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?intent=rent&popular=ready')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Ready to Move
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?intent=rent&popular=owner')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Owner Properties
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?intent=rent&popular=furnished')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Furnished Homes
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?intent=rent&popular=pg')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Single Room / PG
                  </button>
                </li>
              </ul>
            </div>

            {/* Property Types */}
            <div>
              <h4 className="font-bold text-slate-900 text-sm mb-3 border-b border-slate-100 pb-1.5">
                Property Types
              </h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?intent=rent&type=flat')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Flats for rent in {selectedCity}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?intent=rent&type=house')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    House for rent in {selectedCity}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?intent=rent&type=villa')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Villa for rent in {selectedCity}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?intent=rent&type=commercial')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Commercial Space for rent in {selectedCity}
                  </button>
                </li>
              </ul>
            </div>

            {/* Budget */}
            <div>
              <h4 className="font-bold text-slate-900 text-sm mb-3 border-b border-slate-100 pb-1.5">
                Budget
              </h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?intent=rent&maxPrice=1500000')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Under ₹15,000
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      handleItemClick('/properties?intent=rent&minPrice=1500000&maxPrice=3000000')
                    }
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    ₹15,000 – ₹30,000
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      handleItemClick('/properties?intent=rent&minPrice=3000000&maxPrice=5000000')
                    }
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    ₹30,000 – ₹50,000
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?intent=rent&minPrice=5000000')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Above ₹50,000
                  </button>
                </li>
              </ul>
            </div>

            {/* Explore */}
            <div>
              <h4 className="font-bold text-slate-900 text-sm mb-3 border-b border-slate-100 pb-1.5">
                Explore
              </h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?intent=rent&explore=localities')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Localities for Rent in {selectedCity}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/services?category=agreement')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Rental Agreements
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/services?category=verification')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Tenant Verification
                  </button>
                </li>
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'sell' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-8 max-w-4xl">
            <div>
              <h4 className="font-bold text-slate-900 text-sm mb-3 border-b border-slate-100 pb-1.5">
                Quick Actions
              </h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/seller')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full font-bold cursor-pointer"
                  >
                    Post Property for Free
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/seller')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Seller Dashboard
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/services?category=valuation')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Property Valuation Calculator
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 text-sm mb-3 border-b border-slate-100 pb-1.5">
                Seller Packages
              </h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/account')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Verified Seller Badge
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/account')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Premium Listing Promotion
                  </button>
                </li>
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'help' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-8 max-w-4xl">
            <div>
              <h4 className="font-bold text-slate-900 text-sm mb-3 border-b border-slate-100 pb-1.5">
                Buying Guides
              </h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?help=buying')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Home Buying Checklist
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?help=loans')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Home Loan Eligibility & Interest Rates
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 text-sm mb-3 border-b border-slate-100 pb-1.5">
                Renting Guides
              </h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?help=renting')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Tenant Rights & Security Deposit Rules
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleItemClick('/properties?help=agreement')}
                    className="text-slate-600 hover:text-amber-600 hover:translate-x-0.5 transition-all text-left w-full cursor-pointer"
                  >
                    Standard Lease Agreement Format
                  </button>
                </li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
