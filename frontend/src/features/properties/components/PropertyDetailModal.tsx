import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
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
  contactMessage?: string;
}

export function PropertyDetailModal({
  property,
  isOpen,
  onClose,
  onRevealContact,
  contactMessage,
}: PropertyDetailModalProps) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = root.current;
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>('button, a[href], input, select, [tabindex="0"]') ||
          [],
      );
    focusable()[0]?.focus();
    function trapFocus(event: KeyboardEvent) {
      if (event.key !== 'Tab') return;
      const items = focusable();
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    dialog?.addEventListener('keydown', trapFocus);
    return () => {
      dialog?.removeEventListener('keydown', trapFocus);
      if (previous?.isConnected) previous.focus();
    };
  }, [isOpen]);
  if (!property) return null;

  return (
    <div className="property-detail-focus" ref={root}>
      <Modal isOpen={isOpen} onClose={onClose} title={property.title}>
        <div className="space-y-4" data-testid="property-detail-modal">
          <p className="property-data-note">
            Sample listing. Details and contacts are demonstration data, not a live offer.
          </p>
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
                <span className="text-slate-500 block">City:</span>
                <span className="font-semibold">{property.city}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Property category:</span>
                <span className="font-semibold">{property.category}</span>
              </div>
            </div>
          </div>

          {/* Locality Highlights */}
          <div className="space-y-1">
            <h4 className="text-xs font-bold uppercase text-slate-500 tracking-wider">
              Locality & Connectivity
            </h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              {property.locality}, {property.city}. Verified connectivity and registration
              information are not available for this sample listing.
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
            {contactMessage && (
              <div role="status" className="property-error">
                <p>{contactMessage}</p>
                <Link className="property-text-link" to="/auth">
                  Go to sign in
                </Link>
              </div>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
