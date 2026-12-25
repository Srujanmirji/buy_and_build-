import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { HouseShape } from '@/features/ui/HouseShape';
import { toneColors, type SectionTone } from '@/features/ui/tone';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface PeakedPhotoTabProps {
  label: string;
  /** `plain` and `sold` are both drawn white; a sold home is told apart by its words and grey photo. */
  tone?: 'plain' | 'sold' | SectionTone;
  /** How far the tab runs on below the photo's edge, into a white body under it. */
  dip?: number;
}

/** A small house standing on the bottom edge of a photo, saying what the home is: "For sale", "Sold". */
export function PeakedPhotoTab({ label, tone = 'plain', dip = 0 }: PeakedPhotoTabProps) {
  const c = useColors();
  const [size, setSize] = useState({ width: 0, height: 0 });
  // Words start at the shoulders, never up in the roof, where they would sit on the photo.
  const roof = dip > 0 ? 32 : 20;
  const fill = tone === 'plain' || tone === 'sold' ? c.page : toneColors(tone).fill;
  return (
    <View
      style={[styles.tab, { minHeight: 40 + dip, paddingTop: roof, paddingBottom: dip > 0 ? 0 : 2 }]}
      onLayout={({ nativeEvent }) => setSize(nativeEvent.layout)}
    >
      {size.width > 0 ? (
        <View style={styles.shape}>
          <HouseShape width={size.width} height={size.height} roof={roof} radius={6} fill={fill} />
        </View>
      ) : null}
      <Text style={[textStyles.button, { color: c.ink }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tab: {
    position: 'absolute',
    left: pageEdge,
    bottom: 0,
    minWidth: 128,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  shape: { position: 'absolute', top: 0, left: 0 },
});
