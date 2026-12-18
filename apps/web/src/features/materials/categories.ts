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
  category('tools', 'ruler', 'Power & Hand Tools, Scaffolding', 'Power and hand tools, ladders, scaffolding, concrete mixers and paint accessories.'),
  category('aggregates', 'layers', 'Sand, Gravel & POP', 'Sand, gravel, gypsum and plaster of Paris.'),
  category('cement', 'brick', 'OPC, PPC & White Cement', 'Ordinary Portland, Portland Pozzolana and white cement.'),
  category('concrete', 'box', 'RMC, Precast & Pipes', 'Ready-mix concrete, precast concrete, concrete pipes and walls.'),
  category('electrical', 'zap', 'Wires, Switches & Lighting', 'Wires and cables, switches and sockets, MCBs and distribution boards, LED lights.'),
  category('modular_kitchen', 'briefcase', 'Kitchens, Hobs & Wardrobes', 'Kitchen cabinets, sinks and taps, chimneys and hobs, wardrobes and their fittings.'),
  category('paints', 'brush', 'Paints, Primers & Putty', 'Interior and exterior paints, primers, wall putty, textures and wood coatings.'),
  category('roofing', 'home', 'Sheets & Cladding', 'Roofing sheets and wall cladding panels.'),
  category('plumbing', 'droplet', 'Pipes, Taps & Sanitary', 'Plumbing pipes and fittings, taps, sanitary ware, shower and bath fittings, valves.'),
  category('adhesives', 'tag', 'Adhesives, Sealants & Chemicals', 'Adhesives, sealants, tile adhesives and grouts, and construction chemicals.'),
  category('steel', 'crane', 'TMT, Structural & Mesh', 'TMT bars, structural steel, mesh and binding wire.'),
  category('tiles', 'grid', 'Floor, Wall & Outdoor', 'Floor tiles, wall tiles, and outdoor and parking tiles.'),
  category('walling', 'building', 'Bricks & Blocks', 'Bricks, blocks and modern walling.'),
  category('waterproofing', 'shield', 'Waterproofing & Insulation', 'Liquid waterproofing, waterproofing systems and heat reflective coatings.'),
  category('doors_windows', 'key', 'Doors, Windows & Hardware', 'Doors, windows, and their hardware and accessories.'),
  category('plywood', 'layers', 'Plywood, Boards & Laminates', 'Plywood, boards, laminates, veneer, and timber and hard wood.'),
  category('kitchen_bath', 'home', 'Sinks & Faucets', 'Kitchen sinks, faucets and bathroom fittings.'),
  category('hardware', 'tool', 'Doors, Cabinet & Nails', 'Door, cabinet, wardrobe and bed hardware, nails, screws and general fittings.'),
  category('laminates_decor', 'file', 'Acrylic & Panels', 'Laminates, acrylic sheets, veneers and panels.'),
  category('fans_appliances', 'sun', 'Fans & Exhaust', 'Fans, exhausts and home appliances.'),
  category('cctv_networking', 'monitor', 'Cameras & Wi-Fi', 'CCTV cameras and networking equipment.'),
  category('safety', 'alert', 'Helmets & Boots', 'Helmets, boots and workwear for the site.'),
];

export function findMaterialCategory(slug: string): MaterialCategory | undefined {
  return MATERIAL_CATEGORIES.find((item) => item.slug === slug);
}

/** Where a category's own page lives. */
export function categoryPath(slug: string): string {
  return `/materials/category/${encodeURIComponent(slug)}`;
}
