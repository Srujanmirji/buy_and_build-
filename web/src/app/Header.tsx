import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router';
import { Button } from '@buybuild/ui/Button';

export function Header() {
  const [selectedCity, setSelectedCity] = useState('Hyderabad');
  const [headerSearch, setHeaderSearch] = useState('');
  const navigate = useNavigate();

  const navItems = [
    { to: '/properties', label: 'Properties' },
    { to: '/materials', label: 'Materials' },
    { to: '/services', label: 'Services' },
    { to: '/seller', label: 'Become a Seller' },
  ];

  const handleHeaderSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (headerSearch.trim()) {
      navigate(`/materials?search=${encodeURIComponent(headerSearch.trim())}`);
    }
  };

  return (
    <header className="hidden md:flex sticky top-0 z-50 bg-white border-b border-slate-200 shadow-sm w-full">
      <div className="max-w-7xl mx-auto px-6 h-16 w-full flex items-center justify-between gap-6">
        {/* Left: Brand & Integrated Search */}
        <div className="flex items-center gap-6 shrink-0">
          <Link
            to="/"
            aria-label="Buy N Build"
            className="text-xl lg:text-2xl font-black font-heading text-[#053A35] tracking-tight flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-lg bg-[#053A35] text-white flex items-center justify-center font-black text-lg shadow-sm shrink-0">
              🏠
            </span>
            <span className="text-[#053A35] font-extrabold whitespace-nowrap leading-none">
              Buy N Build
            </span>
          </Link>

          {/* Header Search Input */}
          <form onSubmit={handleHeaderSearchSubmit} className="relative flex items-center">
            <div className="relative flex items-center bg-slate-100/90 rounded-full px-4 py-2 border border-slate-200 focus-within:border-[#053A35] focus-within:bg-white w-48 lg:w-60 transition-all">
              <span className="text-slate-400 mr-2 text-sm">🔍</span>
              <input
                type="text"
                value={headerSearch}
                onChange={(e) => setHeaderSearch(e.target.value)}
                placeholder="Search materials..."
                className="w-full bg-transparent text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none"
              />
            </div>
          </form>
        </div>

        {/* Center: Primary Navigation Links */}
        <nav
          className="flex items-center gap-5 h-16 whitespace-nowrap"
          aria-label="Main Navigation"
        >
          {navItems.map((item) => (
            <NavLink
              key={item.label}
              to={item.to}
              className={({ isActive }) =>
                `h-full flex items-center text-xs sm:text-sm font-semibold transition-colors border-b-2 px-1 ${
                  isActive
                    ? 'border-[#053A35] text-[#053A35] font-bold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Right Actions: Location, Sign In, Get Premium */}
        <div className="flex items-center gap-3 shrink-0">
          {/* Location Selector */}
          <div className="relative flex items-center text-xs font-bold text-slate-700 bg-slate-100 px-3 py-1.5 rounded-full border border-slate-200">
            <span className="mr-1 text-slate-500">📍</span>
            <select
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              aria-label="Select City"
              className="bg-transparent font-bold text-slate-800 cursor-pointer focus:outline-none pr-1"
            >
              <option value="Hyderabad">Hyderabad</option>
              <option value="Hubballi–Dharwad">Hubballi–Dharwad</option>
              <option value="Bengaluru">Bengaluru</option>
              <option value="Mumbai">Mumbai</option>
            </select>
          </div>

          <Link to="/auth">
            <Button
              variant="ghost"
              size="sm"
              className="text-xs font-semibold text-slate-700 hover:text-slate-900"
            >
              Sign In
            </Button>
          </Link>

          <Link to="/account">
            <button
              type="button"
              aria-label="Go Premium"
              className="bg-[#053A35] hover:bg-[#032924] text-white text-xs font-bold px-4 py-2 rounded-full transition-colors shadow-sm cursor-pointer whitespace-nowrap"
            >
              Get Premium
            </button>
          </Link>
        </div>
      </div>
    </header>
  );
}
