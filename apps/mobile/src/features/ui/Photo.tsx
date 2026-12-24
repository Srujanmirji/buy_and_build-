import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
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
  /** Product cut-outs: drops the photo's white ground onto the `productPlate` behind it. */
  isOnPlate?: boolean;
  /** Told when the photo will not load and the grey box is drawn instead. */
  onFail?: () => void;
}

/**
 * A photo that fills its parent, which sets the size and corners and hides the
 * overflow. Never read out: the row, tile or button around it says what it is.
 * Pass catalogue paths through `imageUri()` first.
 */
export function Photo({ source, headers, fallbackIcon = 'camera', iconSize = 24, isOnPlate = false, onFail }: PhotoProps) {
  const c = useColors();
  // The source that failed, not a flag, so a new photo in the same place gets its own try.
  const [failed, setFailed] = useState<PhotoSource>(null);
  const hasPhoto = source !== null && source !== '' && source !== failed;

  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        styles.ground,
        { backgroundColor: hasPhoto && isOnPlate ? c.productPlate : c.surface },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {hasPhoto ? (
        // Blending needs Android 10; before it, the photo's own ground shows on the plate.
        <View style={[StyleSheet.absoluteFill, isOnPlate && styles.blend]}>
          <Image
            source={typeof source === 'string' ? { uri: source, headers } : source}
            onError={() => {
              setFailed(source);
              onFail?.();
            }}
            resizeMode="cover"
            style={styles.image}
            accessibilityIgnoresInvertColors
          />
        </View>
      ) : (
        <Icon name={fallbackIcon} size={iconSize} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ground: { alignItems: 'center', justifyContent: 'center', isolation: 'isolate' },
  blend: { mixBlendMode: 'multiply' },
  image: { width: '100%', height: '100%' },
});
