import type { MarketplaceIconName } from '../../shared/components/MarketplaceIcon';
import { CATEGORY_LABEL } from '../../shared/lib/catalogue';

/** A shelf of the marketplace, as the home cards and the category page show it. */
export interface MaterialCategory {
  /** What the server and the URL call it. Keep in step with migration 0068. */
  slug: string;
  /** What the screen calls it. */
  label: string;
  icon: MarketplaceIconName;
  /** The short hint on a card: what is on the shelf. */
  subtitle: string;
  /** One line under the title on the category's own page. */
  description: string;
}

function category(
  slug: string,
  icon: MarketplaceIconName,
  subtitle: string,
  description: string,
): MaterialCategory {
  return { slug, label: CATEGORY_LABEL[slug] ?? slug, icon, subtitle, description };
}

/**
 * The marketplace's categories, in the order the home page shows them.
 *
 * The admin maintains the real list in the database, so a category added there
 * and not here still works — it just has no card until it is added.
 */
export const MATERIAL_CATEGORIES: readonly MaterialCategory[] = [
  category('plywood', 'layers', 'Boards, BWP & HDHMR', 'Plywood, blockboard, MDF and HDHMR boards for furniture and interiors.'),
  category('electrical', 'zap', 'Wires, MCB & Lighting', 'Wires, MCBs, switches, conduits and lighting for every kind of wiring job.'),
  category('cement', 'brick', 'OPC 53 & PPC', 'Cement and binders for foundations, slabs, masonry and plaster.'),
  category('plumbing', 'droplet', 'CPVC, Tanks & Sanitary', 'CPVC and PVC pipes, fittings, overhead tanks and sanitaryware.'),
  category('paints', 'brush', 'Emulsion & Primer', 'Interior and exterior paints, primers and finishes.'),
  category('hardware', 'tool', 'Doors, Cabinet & Nails', 'Door, cabinet, wardrobe and bed hardware, nails, screws and general fittings.'),
  category('kitchen_bath', 'home', 'Sinks & Faucets', 'Kitchen sinks, faucets and bathroom fittings.'),
  category('steel', 'crane', 'TMT & Metal', 'TMT bars and structural steel for reinforcement and fabrication.'),
  category('tiles', 'grid', 'Floor, Wall & Fixing', 'Floor and wall tiles, stone, and the adhesives to fix them.'),
  category('waterproofing', 'shield', 'Repair & Insulation', 'Waterproofing coatings, repair compounds and insulation.'),
  category('adhesives', 'tag', 'Fevicol & Sealants', 'Adhesives, sealants and special construction chemicals.'),
  category('walling', 'building', 'Walling Solutions', 'Bricks, blocks and modern walling solutions.'),
  category('aggregates', 'layers', 'Sand, Rodi & Stone', 'Sand, rodi, stone and other aggregates by the load.'),
  category('concrete', 'box', 'RMC & Precast', 'Ready-mix and precast concrete for durable construction.'),
  category('roofing', 'home', 'Sheets & Cladding', 'Roofing sheets and cladding systems.'),
  category('doors_windows', 'key', 'Frames & Shutters', 'Doors, windows, frames and shutters.'),
  category('modular_kitchen', 'briefcase', 'Wardrobes & Fittings', 'Modular kitchens, wardrobes and their fittings.'),
  category('laminates_decor', 'file', 'Acrylic & Panels', 'Laminates, acrylic sheets, veneers and panels.'),
  category('fans_appliances', 'sun', 'Fans & Exhaust', 'Fans, exhausts and home appliances.'),
  category('cctv_networking', 'monitor', 'Cameras & Wi-Fi', 'CCTV cameras and networking equipment.'),
  category('tools', 'ruler', 'Power & Hand Tools', 'Power tools, hand tools and accessories.'),
  category('safety', 'alert', 'Helmets & Boots', 'Helmets, boots and workwear for the site.'),
];

export function findMaterialCategory(slug: string): MaterialCategory | undefined {
  return MATERIAL_CATEGORIES.find((item) => item.slug === slug);
}

/** Where a category's own page lives. */
export function categoryPath(slug: string): string {
  return `/materials/category/${encodeURIComponent(slug)}`;
}
