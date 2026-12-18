import { Link } from 'react-router';
import { Card } from '@buybuild/ui/Card';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

/** Service businesses list from Services, not through the seller application. */
export function ServicesLinkCard() {
  return (
    <Card className="p-5 border-2 border-dashed border-slate-300 bg-white flex flex-col justify-between">
      <div className="space-y-3">
        <MarketplaceIcon name="tool" className="h-7 w-7 text-slate-500" />
        <h3 className="font-heading font-bold text-base text-slate-900">
          Listing a business or service?
        </h3>
        <p className="text-xs text-slate-600 leading-relaxed font-medium">
          List it from Services. It goes live as soon as you list it; no documents needed.
        </p>
      </div>
      <Link
        to="/services/list-your-business"
        className="mt-4 inline-flex min-h-[44px] items-center self-start rounded-lg bg-slate-900 px-4 text-xs font-black text-white hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
      >
        List it from Services
      </Link>
    </Card>
  );
}
