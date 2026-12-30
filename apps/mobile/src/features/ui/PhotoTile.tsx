import { Pressable, StyleSheet, View } from 'react-native';
import type { Crop } from '@/features/ui/CroppedPicture';
import type { IconName } from '@/features/ui/Icon';
import { Photo, type PhotoSource } from '@/features/ui/Photo';
import { PhotoLabel } from '@/features/ui/PhotoLabel';
import type { SectionTone } from '@/features/ui/tone';
import { useColors } from '@/lib/useColors';
import { radius } from '@/lib/theme';

export interface PhotoTileProps {
  photo: PhotoSource;
  label: string;
  onPress: () => void;
  /** Height over width. */
  ratio?: number;
  /** Drawn large on the section's tint when there is no photo. */
  icon?: IconName;
  tone?: SectionTone;
  /** Where the drawing cuts a bundled picture. The middle by default. */
  crop?: Crop;
}

/** A category or trade: its picture, with the name on a plate at the foot. Takes its column's width. */
export function PhotoTile({ photo, label, onPress, ratio = 1, icon, tone, crop }: PhotoTileProps) {
  const { tint } = useColors(tone);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.tile, { aspectRatio: 1 / ratio }, pressed && styles.pressed]}
    >
      <Photo
        source={photo}
        crop={crop}
        fallbackIcon={icon}
        iconSize={44}
        emptyColor={tone && tint}
      />
      <View style={styles.label}>
        <PhotoLabel label={label} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  label: { position: 'absolute', left: 8, right: 8, bottom: 8 },
  pressed: { opacity: 0.75 },
});
