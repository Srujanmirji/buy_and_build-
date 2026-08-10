import { Modal } from '@buybuild/ui/Modal';
import { Badge } from '@buybuild/ui/Badge';
import { ContactPanel } from '@buybuild/ui/ContactPanel';
import type { PropertyListing } from '../types';
import { formatINR, formatArea } from '../../../lib/formatters';

interface PropertyDetailModalProps {
  property: PropertyListing | null;
  isOpen: boolean;
  onClose: () => void;
  onRevealContact: (id: string) => void;
}

export function PropertyDetailModal({
  property,
  isOpen,
  onClose,
  onRevealContact,
}: PropertyDetailModalProps) {
  if (!property) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={property.title}>
      <div className="space-y-4" data-testid="property-detail-modal">
        {/* Badges & Locality */}
        <div className="flex items-center justify-between">
          <Badge variant={property.propertyType === 'Buy' ? 'primary' : 'neutral'}>
            For {property.propertyType} • {property.category}
          </Badge>
          <span className="text-xs font-semibold text-slate-600">
            📍 {property.locality}, {property.city}
          </span>
        </div>

        {/* Overview Box */}
        <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 space-y-3">
          <div className="flex justify-between items-baseline">
            <span className="text-2xl font-extrabold text-slate-900">
              {formatINR(property.pricePaise)}
            </span>
            <span className="text-sm font-semibold text-slate-600">
              {formatArea(property.areaSqft)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs text-slate-700 pt-2 border-t border-slate-200">
            <div>
              <span className="text-slate-500 block">Bedrooms:</span>
              <span className="font-semibold">
                {property.bedrooms ? `${property.bedrooms} BHK` : 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Owner Role:</span>
              <span className="font-semibold">{property.ownerType}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Facing / Orientation:</span>
              <span className="font-semibold">North-East</span>
            </div>
            <div>
              <span className="text-slate-500 block">Registration Status:</span>
              <span className="font-semibold text-emerald-700">A-Khata Verified</span>
            </div>
          </div>
        </div>

        {/* Locality Highlights */}
        <div className="space-y-1">
          <h4 className="text-xs font-bold uppercase text-slate-500 tracking-wider">
            Locality & Connectivity
          </h4>
          <p className="text-xs text-slate-600 leading-relaxed">
            Located in prime {property.locality}, within 1.5 km of Airport Road & Hubballi Bypass.
            Direct access to hospitals, schools, and local markets.
          </p>
        </div>

        {/* Gated Contact Panel */}
        <div className="pt-2">
          <ContactPanel
            contactState={property.contactState}
            ownerName={property.ownerName}
            ownerRole={`${property.ownerType} (Listing Contact)`}
            onReveal={() => onRevealContact(property.id)}
          />
        </div>
      </div>
    </Modal>
  );
}
