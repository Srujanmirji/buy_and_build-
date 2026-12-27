import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '@/features/ui/Icon';
import { Photo, type PhotoSource } from '@/features/ui/Photo';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { tradePlural } from './providerDisplay';
import { tradeCrop, tradeIcon, tradePicture } from './tradePhotos';

const GAP = 10;

export interface PictureTile {
  key: string;
  label: string;
  photo: PhotoSource;
  icon: IconName;
  onPress: () => void;
  accessibilityLabel?: string;
  /** For tiles that are a choice; left out where they open something. */
  isSelected?: boolean;
}

/** Four to a row, fewer when the words need the room. */
function perRow(width: number, fontScale: number): number {
  if (fontScale > 1.3) return 2;
  return fontScale > 1.1 || width < 340 ? 3 : 4;
}

/** Small pictures of kinds of work, the name under each. Sits between the page's margins. */
export function PictureTiles({ tiles }: { tiles: readonly PictureTile[] }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const count = perRow(width, fontScale);
  const room = width - insets.left - insets.right - 2 * pageEdge - GAP * (count - 1);
  // Rounded down, or a fraction of a pixel sends the last one to the next row.
  const side = Math.floor(room / count);
  return (
    <View style={styles.grid}>
      {tiles.map(({ key, label, photo, icon, onPress, accessibilityLabel = label, isSelected }) => (
        <Pressable
          key={key}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityState={isSelected === undefined ? undefined : { selected: isSelected }}
          style={({ pressed }) => [{ width: side }, pressed && styles.pressed]}
        >
          <View style={styles.photo}>
            <Photo
              source={photo}
              crop={tradeCrop(photo)}
              fallbackIcon={icon}
              iconSize={32}
              emptyColor={c.tint}
            />
            {isSelected ? (
              <View style={[StyleSheet.absoluteFill, styles.chosen, { borderColor: c.accent }]}>
                <View style={[styles.tick, { backgroundColor: c.accent }]}>
                  <Icon name="check" size={16} color={c.onAction} />
                </View>
              </View>
            ) : null}
          </View>
          <Text style={[textStyles.noteStrong, styles.label, { color: c.ink }]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Trades to pick from. */
export function TradeTiles({
  trades,
  onOpen,
}: {
  trades: readonly string[];
  onOpen: (trade: string) => void;
}) {
  return (
    <PictureTiles
      tiles={trades.map((trade) => ({
        key: trade,
        label: tradePlural(trade),
        photo: tradePicture(trade),
        icon: tradeIcon(trade),
        onPress: () => onOpen(trade),
      }))}
    />
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, rowGap: 14 },
  photo: {
    height: 78 * scale,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  chosen: {
    borderWidth: 3,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  tick: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  label: { marginTop: 6, textAlign: 'center' },
  pressed: { opacity: 0.75 },
});
