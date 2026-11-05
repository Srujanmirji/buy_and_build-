import { NavLink, Link } from 'react-router';
export function ServicesNavigation() {
  return (
    <nav aria-label="Services navigation" className="flex flex-wrap gap-3 py-4">
      <NavLink
        end
        to="/services"
        className={({ isActive }) =>
          `px-4 py-2 rounded-xl border font-bold text-sm ${isActive ? 'bg-brand-ink text-white' : 'bg-white text-brand-ink border-outline-variant'}`
        }
      >
        Service providers
      </NavLink>
      <NavLink
        to="/services/experts"
        className={({ isActive }) =>
          `px-4 py-2 rounded-xl border font-bold text-sm ${isActive ? 'bg-brand-ink text-white' : 'bg-white text-brand-ink border-outline-variant'}`
        }
      >
        Expert advisors
      </NavLink>
      <Link className="px-4 py-2 text-primary font-bold text-sm" to="/services/workspace">
        My requests & jobs
      </Link>
      <Link className="px-4 py-2 text-primary font-bold text-sm" to="/services/become-a-provider">
        Become a service provider
      </Link>
    </nav>
  );
}
