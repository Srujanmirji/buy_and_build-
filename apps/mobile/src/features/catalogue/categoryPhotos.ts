import type { PhotoSource } from '@/features/ui/Photo';

/** Photos for the categories the design draws one for, cropped to its frame. The rest are plain rows. */
export const CATEGORY_PHOTOS: Readonly<Record<string, PhotoSource>> = {
  cement: require('../../../assets/categories/cement.jpg'),
  steel: require('../../../assets/categories/steel.jpg'),
  walling: require('../../../assets/categories/walling.jpg'),
  tiles: require('../../../assets/categories/tiles.jpg'),
  electrical: require('../../../assets/categories/electrical.jpg'),
  plumbing: require('../../../assets/categories/plumbing.jpg'),
  paints: require('../../../assets/categories/paints.jpg'),
  plywood: require('../../../assets/categories/plywood.jpg'),
};
