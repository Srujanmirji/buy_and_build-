import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { IconName } from '@/features/ui/Icon';
import { Photo, type PhotoSource } from '@/features/ui/Photo';
import { radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface ArchPhotoProps {
  photo: PhotoSource;
  width: number;
  height: number;
  /** Drawn on the section's tint when there is no photo. */
  icon?: IconName;
  iconSize?: number;
  emptyLabel?: string;
  /** Over the foot of the photo. */
  children?: ReactNode;
}

/** Properties' own picture shape: a home seen through an arched window. */
export function ArchPhoto({
  photo,
  width,
  height,
  icon = 'home',
  iconSize = 28,
  emptyLabel,
  children,
}: ArchPhotoProps) {
  const c = useColors();
  const arch = Math.min(width / 2, height);
  const foot = width > 200 ? radius.card : 12;
  return (
    <View
      style={[
        styles.window,
        {
          width,
          height,
          borderTopLeftRadius: arch,
          borderTopRightRadius: arch,
          borderBottomLeftRadius: foot,
          borderBottomRightRadius: foot,
        },
      ]}
    >
      <Photo
        source={photo}
        fallbackIcon={icon}
        iconSize={iconSize}
        emptyLabel={emptyLabel}
        emptyColor={c.tint}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ window: { overflow: 'hidden', justifyContent: 'flex-end' } });
