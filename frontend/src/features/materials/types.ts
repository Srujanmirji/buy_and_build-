export interface MaterialSKU {
  id: string;
  name: string;
  category:
    | 'Cement'
    | 'Steel'
    | 'Plywood'
    | 'Paints'
    | 'Electrical'
    | 'Plumbing'
    | 'Hardware'
    | 'Kitchen & Bath';
  brand: string;
  specification: string;
  pricePaise: number;
  mrpPaise: number;
  unit: string;
  inStock: boolean;
  minOrderQty: number;
  isVerified: boolean;
  qrVerified?: boolean;
  rating?: number;
  reviewCount?: number;
  deliveryTime?: string;
  imageUrl?: string;
  badge?: string;
  discountPercent?: number;
}

export interface CartItem {
  sku: MaterialSKU;
  quantity: number;
}
