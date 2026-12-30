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
  /** Its photo, in public/categories. */
  photo: string;
}

function category(
  slug: string,
  icon: MarketplaceIconName,
  subtitle: string,
  description: string,
): MaterialCategory {
  const photo = `/categories/${slug.replaceAll('_', '-')}.webp`;
  return { slug, label: CATEGORY_LABEL[slug] ?? slug, icon, subtitle, description, photo };
}

/**
 * The marketplace's categories, what most people building need first: the
 * structure in the first row, then services and finishes, then the rest. Chosen
 * by hand; reorder it from enquiries once there are enough to count.
 *
 * The admin maintains the real list in the database, so a category added there
 * and not here still works — it just has no card until it is added.
 */
export const MATERIAL_CATEGORIES: readonly MaterialCategory[] = [
  category('cement', 'brick', 'OPC, PPC & White Cement', 'Ordinary Portland, Portland Pozzolana and white cement.'),
  category('steel', 'crane', 'TMT, Structural & Mesh', 'TMT bars, structural steel, mesh and binding wire.'),
  category('aggregates', 'layers', 'Sand, Gravel & POP', 'Sand, gravel, gypsum and plaster of Paris.'),
  category('walling', 'building', 'Bricks & Blocks', 'Bricks, blocks and modern walling.'),
  category('plumbing', 'droplet', 'Pipes, Taps & Sanitary', 'Plumbing pipes and fittings, taps, sanitary ware, shower and bath fittings, valves.'),
  category('electrical', 'zap', 'Wires, Switches & Lighting', 'Wires and cables, switches and sockets, MCBs and distribution boards, LED lights.'),
  category('tiles', 'grid', 'Floor, Wall & Outdoor', 'Floor tiles, wall tiles, and outdoor and parking tiles.'),
  category('paints', 'brush', 'Paints, Primers & Putty', 'Interior and exterior paints, primers, wall putty, textures and wood coatings.'),
  category('plywood', 'layers', 'Plywood, Boards & Laminates', 'Plywood, boards, laminates, veneer, and timber and hard wood.'),
  category('doors_windows', 'key', 'Doors, Windows & Hardware', 'Doors, windows, and their hardware and accessories.'),
  category('concrete', 'box', 'RMC, Precast & Pipes', 'Ready-mix concrete, precast concrete, concrete pipes and walls.'),
  category('waterproofing', 'shield', 'Waterproofing & Insulation', 'Liquid waterproofing, waterproofing systems and heat reflective coatings.'),
  category('adhesives', 'tag', 'Adhesives, Sealants & Chemicals', 'Adhesives, sealants, tile adhesives and grouts, and construction chemicals.'),
  category('hardware', 'tool', 'Doors, Cabinet & Nails', 'Door, cabinet, wardrobe and bed hardware, nails, screws and general fittings.'),
  category('roofing', 'home', 'Sheets & Cladding', 'Roofing sheets and wall cladding panels.'),
  category('modular_kitchen', 'briefcase', 'Kitchens, Hobs & Wardrobes', 'Kitchen cabinets, sinks and taps, chimneys and hobs, wardrobes and their fittings.'),
  category('fans_appliances', 'sun', 'Fans & Exhaust', 'Fans, exhausts and home appliances.'),
  category('kitchen_bath', 'home', 'Sinks & Faucets', 'Kitchen sinks, faucets and bathroom fittings.'),
  category('tools', 'ruler', 'Power & Hand Tools, Scaffolding', 'Power and hand tools, ladders, scaffolding, concrete mixers and paint accessories.'),
  category('laminates_decor', 'file', 'Acrylic & Panels', 'Laminates, acrylic sheets, veneers and panels.'),
  category('cctv_networking', 'monitor', 'Cameras & Wi-Fi', 'CCTV cameras and networking equipment.'),
  category('safety', 'alert', 'Helmets & Boots', 'Helmets, boots and workwear for the site.'),
];

export function findMaterialCategory(slug: string): MaterialCategory | undefined {
  return MATERIAL_CATEGORIES.find((item) => item.slug === slug);
}

/** The server's categories in the order above. One with no card here comes last, as the server sent it. */
export function byDemand<T extends { slug: string }>(categories: readonly T[]): T[] {
  const place = (slug: string) => {
    const index = MATERIAL_CATEGORIES.findIndex((item) => item.slug === slug);
    return index === -1 ? MATERIAL_CATEGORIES.length : index;
  };
  return [...categories].sort((a, b) => place(a.slug) - place(b.slug));
}

/** Where a category's own page lives. */
export function categoryPath(slug: string): string {
  return `/materials/category/${encodeURIComponent(slug)}`;
}
