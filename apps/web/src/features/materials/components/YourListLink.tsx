import { Link } from 'react-router';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { useMaterialsOrdering } from '../../../shared/hooks/use-materials-ordering';
import { useEnquiryList } from '../enquiry-list';
import { LIST_PATH } from './AddToListButton';

/** In the page's flow, not fixed to the window, and only once there is a list. */
export function YourListLink({ className = '' }: { className?: string }) {
  const isOrdering = useMaterialsOrdering();
  const count = useEnquiryList()?.length ?? 0;
  if (isOrdering || count === 0) return null;

  return (
    <p className={className}>
      <Link
        to={LIST_PATH}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-300 bg-white px-4 text-sm font-black text-slate-900 no-underline hover:border-slate-900"
      >
        <MarketplaceIcon name="message" className="h-4 w-4" />
        Your list ({count})
      </Link>
    </p>
  );
}
