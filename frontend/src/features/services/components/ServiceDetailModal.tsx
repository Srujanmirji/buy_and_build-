import { Modal } from '@buybuild/ui/Modal';
import { Badge } from '@buybuild/ui/Badge';
import { ContactPanel } from '@buybuild/ui/ContactPanel';
import type { ServiceProvider } from '../types';

interface ServiceDetailModalProps {
  provider: ServiceProvider | null;
  isOpen: boolean;
  onClose: () => void;
  onRevealContact: (id: string) => void;
}

export function ServiceDetailModal({
  provider,
  isOpen,
  onClose,
  onRevealContact,
}: ServiceDetailModalProps) {
  if (!provider) return null;

  const avgRating = (provider.ratingSum / provider.ratingCount).toFixed(1);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={provider.name}>
      <div className="space-y-4" data-testid="service-detail-modal">
        {/* Category & Verification Badge */}
        <div className="flex items-center justify-between">
          <Badge variant="secondary">{provider.category}</Badge>
          <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-1 rounded border border-emerald-200">
            ✓ Aadhaar & PAN Verified
          </span>
        </div>

        {/* Credentials & Metrics */}
        <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 space-y-3">
          <div className="flex justify-between items-center">
            <div>
              <span className="text-xl font-extrabold text-slate-900">⭐ {avgRating}</span>
              <span className="text-xs text-slate-500 ml-1">
                ({provider.ratingCount} Verified Reviews)
              </span>
            </div>
            <Badge variant="secondary">Hubballi–Dharwad Active</Badge>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs text-slate-700 pt-2 border-t border-slate-200">
            <div>
              <span className="text-slate-500 block">Experience:</span>
              <span className="font-semibold text-slate-900">
                {provider.experienceYears} Years Trade Practice
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Completed Projects:</span>
              <span className="font-semibold text-slate-900">
                {provider.projectsCompleted}+ Sites
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Primary Base:</span>
              <span className="font-semibold text-slate-900">{provider.locality}, Hubballi</span>
            </div>
            <div>
              <span className="text-slate-500 block">Service Coverage:</span>
              <span className="font-semibold text-slate-900">Vidyanagar, Gokul Rd, Keshwapur</span>
            </div>
          </div>
        </div>

        {/* Service Scope Description */}
        <div className="space-y-1">
          <h4 className="text-xs font-bold uppercase text-slate-500 tracking-wider">
            Trade Services & Specializations
          </h4>
          <ul className="text-xs text-slate-600 space-y-1 list-disc list-inside">
            <li>Residential & Commercial Site Planning</li>
            <li>On-site Turnkey Supervision & Quality Compliance</li>
            <li>Emergency Repairs & Scheduled Maintenance Contracts</li>
          </ul>
        </div>

        {/* Gated Contact Panel */}
        <div className="pt-2">
          <ContactPanel
            contactState={provider.contactState}
            ownerName={provider.ownerName}
            ownerRole={`${provider.category} Lead Contact`}
            onReveal={() => onRevealContact(provider.id)}
          />
        </div>
      </div>
    </Modal>
  );
}
