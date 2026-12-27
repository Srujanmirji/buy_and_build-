import { StyleSheet, View } from 'react-native';
import { CroppedPicture, type Crop } from '@/features/ui/CroppedPicture';
import { Icon, type IconName } from '@/features/ui/Icon';
import { PlainBag } from '@/features/ui/PlainBag';
import { isPictureName, PICTURE_ICONS, PICTURES } from '@/features/ui/pictures';
import { scale } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** Its foot is cut off by a short tile, as drawn. */
const BAG_WIDTH = 76 * scale;
const CENTRE: Crop = { x: 0.5, y: 0.5 };

/** For the pictures that are not already cut to the drawn frame. */
const CROPS: Readonly<Record<string, Crop>> = {
  walling: { x: 0.8, y: 0.7, zoom: 1.2, origin: '80% 100%' },
  aggregates: { x: 0, y: 1, zoom: 1.5, origin: '0% 80%' },
  concrete: { x: 0.62, y: 0.5 },
  tiles: { x: 0.6, y: 1, zoom: 1.35, origin: '75% 90%' },
  electrical: { x: 0.72, y: 0.5 },
  paints: { x: 0.56, y: 0 },
  plywood: { x: 0.5, y: 0.9, zoom: 1.25, origin: '55% 80%' },
  cctv_networking: { x: 0.62, y: 0 },
  fans_appliances: { x: 0.58, y: 0 },
  adhesives: { x: 0.55, y: 1 },
  safety: { x: 0.34, y: 0.5 },
  // No picture for these two yet; the drawn crops are ready for when there is.
  doors_windows: { x: 1, y: 0.12 },
  modular_kitchen: { x: 0.5, y: 0 },
};

/** A category's picture filling its parent, or its icon when we have none we may ship. Decorative: the name is beside it. */
export function CategoryPicture({ slug, bagWidth = BAG_WIDTH }: { slug: string; bagWidth?: number }) {
  const c = useColors();
  const name = isPictureName(slug) ? slug : null;
  const source = name ? PICTURES[name] : null;
  const icon: IconName = name ? PICTURE_ICONS[name] : 'blocks';

  if (source === null) {
    return (
      <View style={[StyleSheet.absoluteFill, styles.empty, slug === 'cement' && styles.standing, { backgroundColor: c.tint }]}>
        {slug === 'cement' ? <PlainBag width={bagWidth} /> : <Icon name={icon} size={34} color={c.accent} />}
      </View>
    );
  }

  return <CroppedPicture source={source} crop={CROPS[slug] ?? CENTRE} />;
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  standing: { justifyContent: 'flex-start', paddingTop: 6 },
});
