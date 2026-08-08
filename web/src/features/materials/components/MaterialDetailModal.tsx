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

  const totalPaise = sku.pricePaise * quantity;

  const handleAdd = () => {
    onAddToCart(sku, quantity);
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={sku.name}>
      <div className="space-y-4" data-testid="material-detail-modal">
        {/* Status & Category */}
        <div className="flex items-center justify-between">
          <Badge variant="primary">{sku.category}</Badge>
          <Badge variant={sku.inStock ? 'success' : 'error'}>
            {sku.inStock ? 'In Stock at Depot' : 'Out of Stock'}
          </Badge>
        </div>

        {/* Specifications & Description */}
        <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 space-y-2">
          <h4 className="text-xs font-bold uppercase text-slate-500 tracking-wider">
            Technical Specifications
          </h4>
          <p className="text-sm font-semibold text-slate-800">{sku.specification}</p>
          <div className="grid grid-cols-2 gap-2 pt-2 text-xs text-slate-600">
            <div>
              <span className="text-slate-500 block">Unit Type:</span>
              <span className="font-semibold text-slate-900">{sku.unit}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Min. Order Quantity:</span>
              <span className="font-semibold text-slate-900">{sku.minOrderQty} {sku.unit}s</span>
            </div>
            <div>
              <span className="text-slate-500 block">Fulfillment Hub:</span>
              <span className="font-semibold text-slate-900">Hubballi Main Depot</span>
            </div>
            <div>
              <span className="text-slate-500 block">Est. Delivery Window:</span>
              <span className="font-semibold text-slate-900">Same Day / 24 hrs</span>
            </div>
          </div>
        </div>

        {/* Price & Quantity Selector */}
        <div className="pt-2 space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-sm font-medium text-slate-700">Unit Price:</span>
            <span className="text-lg font-bold text-slate-900">
              {formatINR(sku.pricePaise)} / {sku.unit}
            </span>
          </div>

          <div className="flex justify-between items-center bg-slate-100 p-3 rounded-lg">
            <span className="text-sm font-semibold text-slate-800">Order Quantity:</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="w-8 h-8 rounded bg-white font-bold text-slate-700 border border-slate-300 hover:bg-slate-50 disabled:opacity-50"
                disabled={quantity <= sku.minOrderQty}
                onClick={() => setQuantity((q) => Math.max(sku.minOrderQty, q - 1))}
              >
                -
              </button>
              <span className="font-mono font-bold text-slate-900">{quantity}</span>
              <button
                type="button"
                className="w-8 h-8 rounded bg-white font-bold text-slate-700 border border-slate-300 hover:bg-slate-50"
                onClick={() => setQuantity((q) => q + 1)}
              >
                +
              </button>
            </div>
          </div>

          <div className="flex justify-between items-center pt-2 font-bold text-base border-t border-slate-200">
            <span className="text-slate-800">Total Calculation:</span>
            <span className="text-amber-800 font-extrabold text-xl">{formatINR(totalPaise)}</span>
          </div>
        </div>

        {/* Action Button */}
        <Button
          variant="primary"
          className="w-full mt-4 py-3"
          disabled={!sku.inStock}
          onClick={handleAdd}
        >
          Add {quantity} {sku.unit}s to Cart
        </Button>
      </div>
    </Modal>
  );
}
