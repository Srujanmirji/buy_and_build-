import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { IconName } from '@/features/ui/Icon';
import { Photo, type PhotoSource } from '@/features/ui/Photo';
import { displayMaxScale, heroFades, pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface PhotoHeroProps {
  photo: PhotoSource;
  /** Sent with a private photo's address: Post's review of a draft. */
  photoHeaders?: Record<string, string>;
  /** Product cut-outs: the photo sits on the light plate (Product, Enquire). */
  isOnPlate?: boolean;
  /** Height over width, from the design's 412 wide frame: homes 620/412, property 640/412, product 700/412. */
  ratio?: number;
  /** Price, name or message, in the largest type. Two lines at most stay over the fade. */
  title: string;
  /** Read out in place of `title`, where the bare words do not say what they are: a phone number. */
  titleLabel?: string;
  /** Lets the title be copied by a long press. */
  isTitleSelectable?: boolean;
  /** After a price, on its line: "a month", "a kg". */
  titleUnit?: string;
  /** Second line: "3 BHK flat, Gokul Road". */
  line?: string;
  /** Third line, quieter: "1,640 sq ft · Ready to move". */
  detail?: string;
  /** Only where the design draws it: the three section homes, welcome, city and post review. */
  hasTopFade?: boolean;
  /** How far above the photo's bottom edge the title starts. The design runs from 120 to 164. */
  textRise?: number;
  /** Over the top of the photo, below the status bar: `SectionHeader`, or a row of `RoundIconButton`s. */
  top?: ReactNode;
  /** Under the text: the main button, a note, the search pill. */
  children?: ReactNode;
  /** Space above `children`: 20 on the section homes, 24 on every other hero. */
  actionsGap?: number;
  /** Makes the photo itself a button, such as opening the gallery. Needs `photoLabel`. */
  onPressPhoto?: () => void;
  /** Said for that button: "Open photo gallery, 8 photos". */
  photoLabel?: string;
  /** Said in place of a missing photo, or one that will not load. */
  noPhotoLabel?: string;
  fallbackIcon?: IconName;
}

/**
 * The photo that opens a page (SPEC 4.16), from the very top of the screen and
 * behind the status bar. The bottom fade carries the text.
 *
 * The text is laid out from a fixed point on the photo and grows downwards, on
 * to the page, so large text never climbs out of the fade.
 *
 * Put it first in a ScrollView with `contentInsetAdjustmentBehavior="automatic"`
 * and no top or side padding of its own. For an iPhone with side insets, add the
 * screen to `FULL_BLEED` in `sideSafeScreenLayout`, or the photo stops short of the edges.
 */
export function PhotoHero({
  photo,
  photoHeaders,
  isOnPlate = false,
  hasTopFade = false,
  ratio = 620 / 412,
  title,
  titleLabel,
  isTitleSelectable = false,
  titleUnit,
  line,
  detail,
  textRise = 144,
  top,
  children,
  actionsGap = 20,
  onPressPhoto,
  photoLabel,
  noPhotoLabel = 'No photos added yet',
  fallbackIcon = 'camera',
}: PhotoHeroProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [failed, setFailed] = useState<PhotoSource>(null);
  const photoHeight = Math.round(width * ratio);
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    // iPhone insets the scroll view below the status bar, so only there is the photo pulled back up.
    <View style={{ marginTop: process.env.EXPO_OS === 'ios' ? -insets.top : 0 }}>
      <View style={[styles.photo, { height: photoHeight }]}>
        <Photo source={photo} headers={photoHeaders} isOnPlate={isOnPlate} fallbackIcon={fallbackIcon} iconSize={40} onFail={() => setFailed(photo)} />
        {onPressPhoto ? (
          <Pressable
            onPress={onPressPhoto}
            accessibilityRole="button"
            accessibilityLabel={photoLabel}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        {hasTopFade ? <View style={[styles.fade, styles.topFade]} /> : null}
        <View style={[styles.fade, styles.bottomFade]} />
      </View>

      <View style={[styles.over, styles.above, sides, { minHeight: photoHeight - textRise, paddingTop: insets.top + 8 }]}>
        {top}
        {photo === null || photo === failed ? <Text style={[textStyles.caption, { color: c.muted }]}>{noPhotoLabel}</Text> : null}
      </View>

      <View style={[styles.over, sides]}>
        <View style={styles.titleRow} accessible accessibilityRole="header" accessibilityLabel={titleLabel}>
          {/* Capped: 48 is already large, and past this "₹1,25,000" breaks mid-number on a 360 wide phone. */}
          <Text style={[textStyles.display, styles.shrink, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale} selectable={isTitleSelectable}>
            {title}
          </Text>
          {titleUnit ? <Text style={[textStyles.heading, { color: c.inkSoft }]}>{titleUnit}</Text> : null}
        </View>
        {line ? <Text style={[textStyles.heading, styles.line, { color: c.ink }]}>{line}</Text> : null}
        {detail ? <Text style={[textStyles.body, styles.detail, { color: c.inkSoft }]}>{detail}</Text> : null}
        {children ? <View style={[styles.actions, { marginTop: actionsGap }]}>{children}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  fade: { position: 'absolute', left: 0, right: 0, pointerEvents: 'none' },
  topFade: { top: 0, height: heroFades.top.height, experimental_backgroundImage: heroFades.top.image },
  bottomFade: { bottom: 0, height: heroFades.bottom.height, experimental_backgroundImage: heroFades.bottom.image },
  // Taps between the words and the buttons still reach the photo.
  over: { pointerEvents: 'box-none' },
  above: { gap: 12 },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  shrink: { flexShrink: 1 },
  line: { marginTop: 6 },
  detail: { marginTop: 2 },
  actions: { gap: 12 },
});
