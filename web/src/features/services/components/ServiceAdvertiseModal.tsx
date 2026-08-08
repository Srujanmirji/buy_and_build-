import { Modal } from '@buybuild/ui/Modal';
import { Button } from '@buybuild/ui/Button';
import { Badge } from '@buybuild/ui/Badge';

interface ServiceAdvertiseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ServiceAdvertiseModal({ isOpen, onClose }: ServiceAdvertiseModalProps) {
  if (!isOpen) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Advertise With Us — Buy & Build Directory">
      <div className="space-y-6 text-slate-800" data-testid="service-advertise-modal">
        <div className="bg-amber-50 rounded-2xl border border-amber-200 p-4 space-y-1">
          <Badge variant="secondary" shape="pill" className="text-[10px] uppercase font-bold">
            Paid Advertising Network
          </Badge>
          <h3 className="font-heading font-black text-lg text-slate-900">
            Promote your Trade Services to 50,000+ Verified Buyers
          </h3>
          <p className="text-xs text-slate-600 font-medium leading-relaxed">
            Reach top property developers, civil contractors, architects, and home owners across
            India.
          </p>
        </div>

        <div className="space-y-3">
          <h4 className="font-heading font-bold text-xs uppercase tracking-wider text-slate-500">
            Available Promotional Placements:
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1">
              <span className="font-extrabold text-slate-900 block">⭐ Sponsored Strip</span>
              <p className="text-[11px] text-slate-500 font-medium">
                Top placement right below hero search section.
              </p>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1">
              <span className="font-extrabold text-slate-900 block">⚡ In-Grid Promotion</span>
              <p className="text-[11px] text-slate-500 font-medium">
                Highlighted provider card placed inside directory search results.
              </p>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1">
              <span className="font-extrabold text-slate-900 block">📢 Sidebar Banners</span>
              <p className="text-[11px] text-slate-500 font-medium">
                Targeted display ads beside locality trends &amp; market insights.
              </p>
            </div>
          </div>
        </div>

        <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs text-slate-600 font-medium leading-relaxed">
          ℹ️ <span className="font-bold text-slate-800">Please Note:</span> Free Listing creates a
          standard provider directory listing. Paid campaign slots, custom media packages, and
          pricing inquiries are processed directly by the Buy &amp; Build advertising team.
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-4 border-t border-slate-100">
          <Button variant="outline" size="sm" onClick={onClose} type="button">
            Close
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              alert(
                'Advertising information request submitted to the Buy & Build partnerships team.',
              );
              onClose();
            }}
            type="button"
          >
            Request Advertising Information →
          </Button>
        </div>
      </div>
    </Modal>
  );
}
