import { Link } from 'react-router';

export function NotFound() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6 bg-surface text-on-surface">
      <div className="max-w-md w-full bg-surface-container-lowest rounded-xl shadow-card border border-outline-variant p-8 text-center">
        <span className="inline-block px-3 py-1 bg-secondary-container/20 text-on-secondary-container text-xs font-semibold rounded-full mb-3">
          404 Not Found
        </span>
        <h1 className="text-2xl font-bold font-heading text-on-surface mb-2">Page Not Found</h1>
        <p className="text-on-surface-variant mb-6 text-sm">
          The requested page could not be located on the platform.
        </p>
        <Link
          to="/"
          className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 bg-primary-container hover:bg-primary text-on-primary-container font-bold text-sm rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
        >
          Return to Foundation
        </Link>
      </div>
    </div>
  );
}
