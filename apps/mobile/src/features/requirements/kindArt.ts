import type { Crop } from '@/features/ui/CroppedPicture';
import type { IconName } from '@/features/ui/Icon';
import type { PictureName } from '@/features/ui/pictures';
import type { RequirementPropertyType } from './requirementForm';

export interface KindArt {
  /** Null: we have no picture of this kind, so its icon is drawn. */
  picture: PictureName | null;
  icon: IconName;
  /** Where the form's tile cuts the picture, as drawn. Left out, the middle. */
  crop?: Crop;
  /** For the square thumb, where the tile's cut would miss the house. */
  thumbCrop?: Crop;
}

/** A picture or icon for every kind a requirement can name. They show a kind of thing, never one property. */
const ART: Record<string, KindArt> = {
  apartment: { picture: 'apartment', icon: 'building', crop: { x: 0.58, y: 0.5 } },
  villa: {
    picture: 'villaBanner',
    icon: 'home',
    crop: { x: 0, y: 0.5 },
    thumbCrop: { x: 0.5, y: 0.5 },
  },
  // A little closer from the top, so the cut-out's ragged foot is not seen.
  independent_house: {
    picture: 'houseCut',
    icon: 'home',
    crop: { x: 0.5, y: 0.5, zoom: 1.08, origin: '50% 0%' },
  },
  plot: { picture: 'plot', icon: 'area', crop: { x: 0.5, y: 0.3 } },
  commercial_office: { picture: 'commercial_office', icon: 'building', crop: { x: 0.5, y: 0.4 } },
  commercial_shop: { picture: null, icon: 'shop' },
  builder_floor: { picture: null, icon: 'floors' },
  warehouse: { picture: null, icon: 'warehouse' },
  agricultural: { picture: null, icon: 'leaf' },
  pg: { picture: null, icon: 'bed' },
  hospitality: { picture: null, icon: 'bed' },
};

export const kindArt = (kind: string): KindArt => ART[kind] ?? { picture: null, icon: 'building' };

export const MIDDLE: Crop = { x: 0.5, y: 0.5 };

/** The one kind that pictures a whole requirement: the villa if it asks for one, else the first. */
export const leadKind = (kinds: readonly RequirementPropertyType[]): string =>
  kinds.includes('villa') ? 'villa' : (kinds[0] ?? 'apartment');
