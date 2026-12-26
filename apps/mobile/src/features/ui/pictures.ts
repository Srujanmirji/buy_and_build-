import type { IconName } from './Icon';

/**
 * The pictures page 2 draws, bundled with the app (sources and licences:
 * assets/pictures/SOURCES.md). Property kinds, material categories and trades
 * are keyed by the API's own slugs; `...Cut` names are cut-outs with no ground.
 *
 * Null means we have no picture we may ship: draw `PICTURE_ICONS[name]`, or
 * `PlainBag` for `bag` and `cement`. They show a kind of thing, never one
 * business's work or one seller's product.
 */
const bundled = {
  // Section tabs.
  house: require('../../../assets/pictures/tab-house.webp'),
  bag: null,
  worker: require('../../../assets/pictures/tab-worker.webp'),

  // Hero cut-outs.
  houseCut: require('../../../assets/pictures/cut-house.webp'),
  villaCut: require('../../../assets/pictures/cut-villa.webp'),
  officeCut: require('../../../assets/pictures/cut-office.webp'),
  electricianCut: require('../../../assets/pictures/cut-electrician.webp'),
  contractorCut: require('../../../assets/pictures/cut-contractor.webp'),
  engineerCut: require('../../../assets/pictures/cut-engineer.webp'),
  steelCut: require('../../../assets/pictures/cut-steel.webp'),

  // Photos across the top of a card, already cut to the drawn frame.
  villaBanner: require('../../../assets/pictures/banner-villa.webp'),
  houseBanner: require('../../../assets/pictures/banner-house.webp'),

  // Property kinds.
  villa: require('../../../assets/pictures/kind-villa.webp'),
  apartment: require('../../../assets/pictures/kind-apartment.webp'),
  plot: require('../../../assets/pictures/surveyor.webp'),
  builder_floor: null,
  commercial_shop: null,
  commercial_office: require('../../../assets/pictures/kind-office.webp'),
  pg: null,

  // Material categories.
  cement: null,
  steel: require('../../../assets/pictures/cut-steel.webp'),
  walling: require('../../../assets/pictures/mason.webp'),
  tiles: require('../../../assets/pictures/interior-designer.webp'),
  aggregates: require('../../../assets/pictures/aggregates.webp'),
  concrete: require('../../../assets/pictures/concrete.webp'),
  roofing: require('../../../assets/pictures/cat-roofing.webp'),
  doors_windows: null,
  electrical: require('../../../assets/pictures/electrician.webp'),
  plumbing: require('../../../assets/pictures/cat-plumbing.webp'),
  waterproofing: null,
  adhesives: require('../../../assets/pictures/tiler.webp'),
  hardware: null,
  tools: require('../../../assets/pictures/cat-tools.webp'),
  modular_kitchen: null,
  paints: require('../../../assets/pictures/painter.webp'),
  plywood: require('../../../assets/pictures/carpenter.webp'),
  kitchen_bath: require('../../../assets/pictures/cat-kitchen-bath.webp'),
  fans_appliances: require('../../../assets/pictures/ac-repair.webp'),
  cctv_networking: require('../../../assets/pictures/cctv.webp'),
  safety: require('../../../assets/pictures/safety-officer.webp'),

  // Trades.
  electricians: require('../../../assets/pictures/electrician.webp'),
  architects: require('../../../assets/pictures/architect.webp'),
  contractors: require('../../../assets/pictures/civil-engineer.webp'),
  plumbers: require('../../../assets/pictures/plumber.webp'),
  masonry: require('../../../assets/pictures/mason.webp'),
  carpenters: require('../../../assets/pictures/carpenter.webp'),
  hvac: require('../../../assets/pictures/ac-repair.webp'),
  painting: require('../../../assets/pictures/painter.webp'),
  flooring: require('../../../assets/pictures/tiler.webp'),
  fabrication: require('../../../assets/pictures/welder.webp'),
  packers_and_movers: require('../../../assets/pictures/moving.webp'),
  interiors: require('../../../assets/pictures/interior-designer.webp'),

  // A steel fixer at work, for the top of the steel page.
  steelWork: require('../../../assets/pictures/rebar.webp'),
};

export type PictureName = keyof typeof bundled;

export const PICTURES: Readonly<Record<PictureName, number | null>> = bundled;

/** What to draw when a picture is missing or will not load. */
export const PICTURE_ICONS: Readonly<Record<PictureName, IconName>> = {
  house: 'home',
  bag: 'box',
  worker: 'user',
  houseCut: 'home',
  villaCut: 'home',
  officeCut: 'building',
  electricianCut: 'user',
  contractorCut: 'user',
  engineerCut: 'user',
  steelCut: 'box',
  villaBanner: 'home',
  houseBanner: 'home',
  villa: 'home',
  apartment: 'building',
  plot: 'area',
  builder_floor: 'floors',
  commercial_shop: 'shop',
  commercial_office: 'building',
  pg: 'bed',
  cement: 'box',
  steel: 'box',
  walling: 'blocks',
  tiles: 'grid',
  aggregates: 'box',
  concrete: 'box',
  roofing: 'home',
  doors_windows: 'door',
  electrical: 'bolt',
  plumbing: 'water',
  waterproofing: 'waterproofing',
  adhesives: 'box',
  hardware: 'hardware',
  tools: 'wrench',
  modular_kitchen: 'kitchen',
  paints: 'pencil',
  plywood: 'ruler',
  kitchen_bath: 'bath',
  fans_appliances: 'fan',
  cctv_networking: 'cctv',
  safety: 'shield',
  electricians: 'bolt',
  architects: 'document',
  contractors: 'building',
  plumbers: 'water',
  masonry: 'blocks',
  carpenters: 'wrench',
  hvac: 'airConditioner',
  painting: 'pencil',
  flooring: 'grid',
  fabrication: 'wrench',
  packers_and_movers: 'box',
  interiors: 'sofa',
  steelWork: 'box',
};

/** For a slug from the API, which may name a kind we have never drawn. */
export const isPictureName = (name: string): name is PictureName => Object.hasOwn(bundled, name);
