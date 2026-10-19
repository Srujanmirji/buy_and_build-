import { useState } from 'react';
import { Modal } from '@buybuild/ui/Modal';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import type { MaterialSKU } from '../types';
import { formatINR } from '../../../lib/formatters';

interface MaterialDetailModalProps {
  sku: MaterialSKU | null;
  isOpen: boolean;
  onClose: () => void;
  onAddToCart: (sku: MaterialSKU, quantity: number) => void;
}

export function MaterialDetailModal({
  sku,
  isOpen,
  onClose,
  onAddToCart,
}: MaterialDetailModalProps) {
  const [quantity, setQuantity] = useState(sku?.minOrderQty || 1);

  if (!sku) return null;

  const totalPaise = sku.pricePaise === null ? null : sku.pricePaise * quantity;

  const handleAdd = () => {
    onAddToCart(sku, quantity);
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={sku.name}>
      <div className="space-y-4" data-testid="material-detail-modal">
        {/* Top Badges */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge variant="primary">{sku.brand || sku.category}</Badge>
            {sku.qrVerified && (
              <span className="bg-emerald-100 text-emerald-800 text-[11px] font-black px-2.5 py-1 rounded-md flex items-center gap-1 border border-emerald-300">
                <span>🛡️</span>
                <span>Direct Manufacturer Seal</span>
              </span>
            )}
          </div>
          <Badge variant={sku.inStock ? 'primary' : 'error'}>
            {sku.inStock ? 'In Stock at Depot' : 'Out of Stock'}
          </Badge>
        </div>

        {/* Product Image & Key Metrics */}
        {sku.imageUrl && (
          <div className="bg-surface rounded-xl p-4 flex items-center justify-center h-48 relative border border-slate-200">
            <img
              src={sku.imageUrl}
              alt={sku.name}
              className="max-h-40 object-contain drop-shadow-md"
            />
            {sku.deliveryTime && (
              <span className="absolute bottom-3 left-3 bg-brand-ink text-white text-xs font-extrabold px-3 py-1 rounded-full shadow-sm">
                {sku.deliveryTime}
              </span>
            )}
          </div>
        )}

        {/* Specifications & Description */}
        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
          <h4 className="text-xs font-bold uppercase text-slate-500 tracking-wider">
            Technical Specifications
          </h4>
          <p className="text-sm font-semibold text-slate-900">{sku.specification}</p>
          <div className="grid grid-cols-2 gap-3 pt-2 text-xs text-slate-700">
            <div>
              <span className="text-slate-500 block">Brand Manufacturer:</span>
              <span className="font-bold text-slate-900">{sku.brand || 'Original Brand'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Unit Packaging:</span>
              <span className="font-bold text-slate-900">{sku.unit}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Min Order Requirement:</span>
              <span className="font-bold text-slate-900">
                {sku.minOrderQty} {sku.unit}(s)
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Delivery Fulfillment:</span>
              <span className="font-bold text-slate-900">
                {sku.deliveryTime || 'Bangalore Express Hub'}
              </span>
            </div>
          </div>
        </div>

        {/* QR Authenticity Guarantee Box */}
        <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3 flex items-start gap-3">
          <span className="text-xl">📱</span>
          <div className="text-xs space-y-0.5">
            <p className="font-extrabold text-amber-900">Buy N Build Scan-on-Delivery Guarantee</p>
            <p className="text-amber-800/90 font-medium">
              Every item has a tamper-proof QR seal. Scan with your phone on delivery to view
              official manufacturer batch test certificate.
            </p>
          </div>
        </div>

        {/* Price & Quantity Selector */}
        <div className="pt-2 space-y-3">
          <div className="flex justify-between items-baseline">
            <span className="text-xs font-bold text-slate-600">Unit Direct Price:</span>
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-black font-heading text-slate-900">
                {sku.pricePaise === null ? 'Price on request' : formatINR(sku.pricePaise)}
              </span>
              {sku.pricePaise !== null && sku.mrpPaise && (
                <span className="text-xs text-slate-400 line-through font-semibold">
                  {formatINR(sku.mrpPaise)}
                </span>
              )}
              <span className="text-xs font-bold text-slate-500">/ {sku.unit}</span>
            </div>
          </div>

          <div className="flex justify-between items-center bg-slate-100 p-3 rounded-xl">
            <span className="text-sm font-bold text-slate-800">Select Quantity:</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="w-9 h-9 rounded-lg bg-white font-black text-slate-800 border border-slate-300 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                disabled={quantity <= sku.minOrderQty}
                onClick={() => setQuantity((q) => Math.max(sku.minOrderQty, q - 1))}
              >
                -
              </button>
              <span className="font-mono font-black text-slate-900 text-base px-1">{quantity}</span>
              <button
                type="button"
                className="w-9 h-9 rounded-lg bg-white font-black text-slate-800 border border-slate-300 hover:bg-slate-50 cursor-pointer"
                onClick={() => setQuantity((q) => q + 1)}
              >
                +
              </button>
            </div>
          </div>

          <div className="flex justify-between items-center pt-2 font-bold text-base border-t border-slate-200">
            <span className="text-slate-800">Total Payable:</span>
            <span className="text-brand-ink font-black text-2xl">
              {totalPaise === null ? 'On request' : formatINR(totalPaise)}
            </span>
          </div>
        </div>

        {/* Action Button */}
        <Button
          variant="primary"
          className="w-full py-3 text-sm font-extrabold"
          disabled={!sku.inStock}
          onClick={handleAdd}
        >
          Add {quantity} {sku.unit}(s) to Order
        </Button>
      </div>
    </Modal>
  );
}
