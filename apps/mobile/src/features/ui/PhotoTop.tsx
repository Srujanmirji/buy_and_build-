import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { PeakedPhotoTab } from '@/features/ui/PeakedPhotoTab';
import { Photo, type PhotoSource } from '@/features/ui/Photo';
import { useColors } from '@/lib/useColors';

export interface PhotoTopProps {
  photo: PhotoSource;
  /** Sent with a private photo's address: Post's review of a draft. */
  photoHeaders?: Record<string, string>;
  /** Height over width. The property page is drawn 452 on 412. */
  ratio?: number;
  /** On the house tab at the foot of the photo: "For sale", "Sold". */
  status?: string;
  /** A row over the top of the photo, below the status bar: back, share, save. */
  top?: ReactNode;
  /** Said for the photo as a button: "Open photo gallery, 8 photos". */
  photoLabel?: string;
  /** Makes the photo itself a button. Needs `photoLabel`. */
  onPressPhoto?: () => void;
  /** At the photo's lower right: "All photos". */
  corner?: ReactNode;
  /** Puts `corner` at the lower left instead: the builder's page. */
  isCornerLeft?: boolean;
  /** Said in place of a missing photo, or one that will not load. */
  noPhotoLabel?: string;
}

/** The white body's top edge, which runs up over the foot of the photo, and how far the tab dips into it. */
const LIP = 40;
const DIP = 14;

/**
 * The photo that opens a page, behind the status bar, with the page's white body
 * lapping over its foot. No words sit on the photo itself.
 *
 * Put it first in a ScrollView with `contentInsetAdjustmentBehavior="automatic"`
 * and no top or side padding of its own.
 */
export function PhotoTop({
  photo,
  photoHeaders,
  ratio = 452 / 412,
  status,
  top,
  photoLabel,
  onPressPhoto,
  corner,
  isCornerLeft,
  noPhotoLabel = 'No photos added yet',
}: PhotoTopProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const sides = { left: 16 + insets.left, right: 16 + insets.right };

  return (
    // iPhone insets the scroll view below the status bar, so only there is the photo pulled back up.
    <View style={{ marginTop: process.env.EXPO_OS === 'ios' ? -insets.top : 0 }}>
      <View style={[styles.photo, { height: Math.round(width * ratio) }]}>
        <Photo source={photo} headers={photoHeaders} iconSize={40} emptyLabel={noPhotoLabel} />
        {onPressPhoto ? (
          <Pressable
            onPress={onPressPhoto}
            accessibilityRole="button"
            accessibilityLabel={photoLabel}
            style={({ pressed }) => [StyleSheet.absoluteFill, pressed && { backgroundColor: c.sheetScrim }, styles.press]}
          />
        ) : null}
        {/* The clock and battery are dark: over a night photo they need light behind them. */}
        <View style={[styles.fade, { height: insets.top + 24 }]}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="clock" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={c.page} stopOpacity={0.9} />
                <Stop offset="0.5" stopColor={c.page} stopOpacity={0.75} />
                <Stop offset="1" stopColor={c.page} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#clock)" />
          </Svg>
        </View>
        {top ? <View style={[styles.top, sides, { top: insets.top + 8 }]}>{top}</View> : null}
        {corner ? (
          <View style={[styles.corner, isCornerLeft ? { left: 20 + insets.left } : { right: sides.right }]}>
            {corner}
          </View>
        ) : null}
        <View style={[styles.lip, { backgroundColor: c.page }]} />
        {status ? (
          <View style={[styles.status, { left: insets.left }]}>
            <PeakedPhotoTab label={status} dip={DIP} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { overflow: 'hidden' },
  // Faint, so a press shows without hiding the home.
  press: { opacity: 0.35 },
  fade: { position: 'absolute', top: 0, left: 0, right: 0, pointerEvents: 'none' },
  top: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 8, pointerEvents: 'box-none' },
  corner: { position: 'absolute', bottom: LIP + 20 },
  lip: { position: 'absolute', left: 0, right: 0, bottom: -1, height: LIP, borderTopLeftRadius: 8, borderTopRightRadius: 8, pointerEvents: 'none' },
  status: { position: 'absolute', right: 0, bottom: LIP - DIP - 1, height: 0, pointerEvents: 'none' },
});
