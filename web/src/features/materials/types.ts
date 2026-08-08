export interface MaterialSKU {
  id: string;
  name: string;
  category: 'Cement' | 'Steel' | 'Plywood' | 'Paints' | 'Electrical' | 'Plumbing';
  specification: string;
  pricePaise: number;
  unit: string;
  inStock: boolean;
  minOrderQty: number;
  isVerified: boolean;
}

export interface CartItem {
  sku: MaterialSKU;
  quantity: number;
}
