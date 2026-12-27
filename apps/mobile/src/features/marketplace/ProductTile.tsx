import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialPhoto } from '@/features/catalogue/MaterialPhoto';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const TILE_PHOTO = 138 * scale;
const ROW_PHOTO = 120 * scale;

export interface ProductTileProps {
  category: string;
  imageUrl: string | null | undefined;
  name: string;
  /** "3 shops near you", under the name. */
  detail?: string;
  /** Left out where none is known: `isLocked` then says a pincode would show it. */
  price?: string;
  /** What the price is for. */
  caption?: string;
  isLocked?: boolean;
  onPress: () => void;
  action?: { label: string; accessibilityLabel: string; onPress: () => void };
}

const LOCKED = 'Price needs a pincode';

function Words({ name, detail, price, caption, isLocked, isTile }: ProductTileProps & { isTile: boolean }) {
  const c = useColors();
  return (
    <>
      <Text style={[isTile ? textStyles.rowTitle : textStyles.price, { color: c.ink }]}>{name}</Text>
      {detail ? <Text style={[textStyles.note, { color: c.muted }]}>{detail}</Text> : null}
      {price ? <Text style={[textStyles.price, styles.price, { color: c.ink }]}>{price}</Text> : null}
      {caption ? <Text style={[textStyles.note, { color: c.muted }]}>{caption}</Text> : null}
      {isLocked ? (
        <View style={styles.locked}>
          <Icon name="lock" size={14} color={c.ink} />
          <Text style={[textStyles.noteStrong, styles.shrink, { color: c.ink }]}>{LOCKED}</Text>
        </View>
      ) : null}
    </>
  );
}

const spoken = ({ name, detail, price, caption, isLocked }: ProductTileProps) =>
  [name, detail, price, caption, isLocked ? LOCKED : ''].filter(Boolean).join(', ');

function Action({ action }: Pick<ProductTileProps, 'action'>) {
  if (!action) return null;
  return (
    <View style={styles.action}>
      <Button label={action.label} variant="soft" size="small" isStretched accessibilityLabel={action.accessibilityLabel} onPress={action.onPress} />
    </View>
  );
}

/** Half a row: the picture, the words, and one button at the foot. */
export function ProductTile(props: ProductTileProps) {
  const c = useColors();
  return (
    <View style={[styles.tile, { backgroundColor: c.page }]}>
      <Pressable
        onPress={props.onPress}
        accessibilityRole="button"
        accessibilityLabel={spoken(props)}
        style={({ pressed }) => [styles.grow, pressed && styles.pressed]}
      >
        <View style={[styles.photo, { height: TILE_PHOTO }]}>
          <MaterialPhoto category={props.category} imageUrl={props.imageUrl} height={TILE_PHOTO} />
        </View>
        <View style={styles.tileWords}>
          <Words {...props} isTile />
        </View>
      </Pressable>
      <Action action={props.action} />
    </View>
  );
}

/** The full width: the picture at the left, the words and the button beside it. */
export function ProductRow(props: ProductTileProps) {
  const c = useColors();
  return (
    <View style={[styles.row, { backgroundColor: c.page }]}>
      {/* The words are the button a screen reader meets; this only widens the touch. */}
      <Pressable onPress={props.onPress} accessible={false} focusable={false} style={[styles.photo, styles.rowPhoto]}>
        <MaterialPhoto category={props.category} imageUrl={props.imageUrl} height={ROW_PHOTO} />
      </Pressable>
      <View style={styles.rowColumn}>
        <Pressable
          onPress={props.onPress}
          accessibilityRole="button"
          accessibilityLabel={spoken(props)}
          style={({ pressed }) => [styles.target, pressed && styles.pressed]}
        >
          <Words {...props} isTile={false} />
        </Pressable>
        <Action action={props.action} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, padding: 8, borderRadius: radius.card, borderCurve: 'continuous' },
  grow: { flexGrow: 1 },
  photo: { overflow: 'hidden', borderRadius: radius.control, borderCurve: 'continuous' },
  tileWords: { paddingHorizontal: 4, paddingTop: 10, gap: 2 },
  row: { flexDirection: 'row', gap: 14, padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  rowPhoto: { width: ROW_PHOTO, minHeight: ROW_PHOTO },
  rowColumn: { flex: 1, justifyContent: 'space-between' },
  target: { minHeight: 48, gap: 2 },
  price: { marginTop: 2 },
  locked: { marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
  action: { marginTop: 10 },
  pressed: { opacity: 0.75 },
});
