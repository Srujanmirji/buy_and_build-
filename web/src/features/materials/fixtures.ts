import type { MaterialSKU } from './types';

export const MATERIALS_CATALOG: MaterialSKU[] = [
  {
    id: 'mat-101',
    name: 'UltraTech Super Cement (OPC 53 Grade)',
    category: 'Cement',
    specification: '50kg Moisture-Proof Bag',
    pricePaise: 38000, // ₹380
    unit: 'bag',
    inStock: true,
    minOrderQty: 10,
    isVerified: true,
  },
  {
    id: 'mat-102',
    name: 'ACC Gold Water Shield Cement',
    category: 'Cement',
    specification: '50kg Water Resistant Bag',
    pricePaise: 41000, // ₹410
    unit: 'bag',
    inStock: true,
    minOrderQty: 10,
    isVerified: true,
  },
  {
    id: 'mat-103',
    name: 'Tata Tiscon 550SD TMT Rebars (12mm)',
    category: 'Steel',
    specification: 'Fe550D Super Ductile Steel Rods',
    pricePaise: 5600, // ₹56 / kg
    unit: 'kg',
    inStock: true,
    minOrderQty: 100,
    isVerified: true,
  },
  {
    id: 'mat-104',
    name: 'Jindal Panther Fe550D TMT Steel (16mm)',
    category: 'Steel',
    specification: 'Corrosion Resistant TMT Bars',
    pricePaise: 5400, // ₹54 / kg
    unit: 'kg',
    inStock: true,
    minOrderQty: 100,
    isVerified: true,
  },
  {
    id: 'mat-105',
    name: 'CenturyPly Club Prime Plywood (19mm)',
    category: 'Plywood',
    specification: 'Boiling Water Proof BWP Grade',
    pricePaise: 125000, // ₹1,250 / sheet
    unit: 'sheet',
    inStock: true,
    minOrderQty: 5,
    isVerified: true,
  },
  {
    id: 'mat-106',
    name: 'Asian Paints Apex Ultima Exterior Paint',
    category: 'Paints',
    specification: '20 Litre Bucket • Emulsion Weather Guard',
    pricePaise: 480000, // ₹4,800 / bucket
    unit: 'bucket',
    inStock: true,
    minOrderQty: 1,
    isVerified: true,
  },
  {
    id: 'mat-107',
    name: 'Finolex 3-Core Flexible Copper Cable (2.5 sq mm)',
    category: 'Electrical',
    specification: '90m Roll • Flame Retardant (FR)',
    pricePaise: 295000, // ₹2,950 / roll
    unit: 'roll',
    inStock: true,
    minOrderQty: 1,
    isVerified: true,
  },
  {
    id: 'mat-108',
    name: 'Astral Silencio PVC Underground Drainage Pipes',
    category: 'Plumbing',
    specification: '110mm x 3m Length Pipe',
    pricePaise: 89000, // ₹890 / pipe
    unit: 'pipe',
    inStock: false,
    minOrderQty: 2,
    isVerified: true,
  },
];
