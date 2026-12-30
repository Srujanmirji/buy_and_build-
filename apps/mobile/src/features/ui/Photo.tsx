import { useState } from 'react';
import { Image, StyleSheet, Text, View, type ColorValue } from 'react-native';
import { CroppedPicture, type Crop } from '@/features/ui/CroppedPicture';
import { Icon, type IconName } from '@/features/ui/Icon';
import { palettes, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** A photo's address, a photo bundled with `require`, or null when there is none. */
export type PhotoSource = string | number | null;

export interface PhotoProps {
  source: PhotoSource;
  /** Sent with a web address: a draft's photos open only for the account that posted it. */
  headers?: Record<string, string>;
  /** Drawn on grey when there is no photo or it will not load. */
  fallbackIcon?: IconName;
  iconSize?: number;
  /** Product cut-outs: drops the photo's white ground onto the `plate` colour behind it. */
  isOnPlate?: boolean;
  /** Fits the whole photo inside, where the default fills the parent and cuts the edges. */
  isWhole?: boolean;
  /** A floor plan: its black lines may have no ground of their own, so it gets white paper in both themes. */
  isPaper?: boolean;
  /** Behind the icon when there is no photo. Behind a photo it is always `plate`, light in both themes. */
  plateColor?: ColorValue;
  /** Words under the icon when there is nothing to show: "No photo yet". */
  emptyLabel?: string;
  /** Where the icon and `emptyLabel` sit: this far from the top, clear of a plate over the foot. Centred by default. */
  emptyTop?: number;
  /** Space kept at their right, for a button over the corner. */
  emptyRight?: number;
  /** Between the icon and `emptyLabel`. */
  emptyGap?: number;
  /** Behind them, in place of grey. */
  emptyColor?: ColorValue;
  /** Where the drawing cuts a bundled picture. The middle by default, and always for a web address. */
  crop?: Crop;
  /** Told when the photo will not load and the grey box is drawn instead. */
  onFail?: () => void;
}

/**
 * A photo that fills its parent, which sets the size and corners and hides the
 * overflow. Only `emptyLabel` is read out: the row, tile or button around it says what it is.
 * Pass catalogue paths through `imageUri()` first.
 */
export function Photo({
  source,
  headers,
  fallbackIcon = 'camera',
  iconSize = 24,
  isOnPlate = false,
  isWhole = false,
  isPaper = false,
  plateColor,
  emptyLabel,
  emptyTop,
  emptyRight = 0,
  emptyGap = 6,
  emptyColor,
  crop,
  onFail,
}: PhotoProps) {
  const c = useColors();
  // The source that failed, not a flag, so a new photo in the same place gets its own try.
  const [failed, setFailed] = useState<PhotoSource>(null);
  const hasPhoto = source !== null && source !== '' && source !== failed;

  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        styles.ground,
        {
          backgroundColor:
            isPaper && hasPhoto
              ? palettes.light.neutral.page
              : isOnPlate && (hasPhoto || plateColor)
                ? hasPhoto
                  ? c.plate
                  : plateColor
                : (!hasPhoto && emptyColor) || c.surface,
        },
        !hasPhoto &&
          emptyTop !== undefined && {
            justifyContent: 'flex-start',
            paddingTop: emptyTop,
            paddingRight: emptyRight,
          },
      ]}
      accessibilityElementsHidden={hasPhoto || !emptyLabel}
      importantForAccessibility={hasPhoto || !emptyLabel ? 'no-hide-descendants' : 'auto'}
    >
      {hasPhoto && crop && typeof source === 'number' ? (
        <View style={[StyleSheet.absoluteFill, styles.clip]}>
          <CroppedPicture source={source} crop={crop} />
        </View>
      ) : hasPhoto ? (
        // Blending needs Android 10; before it, the photo's own ground shows on the plate.
        <View style={[StyleSheet.absoluteFill, isOnPlate && styles.blend]}>
          <Image
            // Android sends the headers only of a source given in a list.
            source={typeof source === 'string' ? [{ uri: source, headers }] : source}
            onError={() => {
              setFailed(source);
              onFail?.();
            }}
            resizeMode={isWhole ? 'contain' : 'cover'}
            style={styles.image}
            accessibilityIgnoresInvertColors
          />
        </View>
      ) : (
        <>
          <Icon name={fallbackIcon} size={iconSize} />
          {emptyLabel ? (
            <Text style={[textStyles.note, styles.empty, { marginTop: emptyGap, color: c.ink }]}>
              {emptyLabel}
            </Text>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ground: { alignItems: 'center', justifyContent: 'center', isolation: 'isolate' },
  empty: { paddingHorizontal: 8, textAlign: 'center' },
  blend: { mixBlendMode: 'multiply' },
  clip: { overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
});
