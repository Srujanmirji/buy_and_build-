import { useState } from 'react';
import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { displayMaxScale, heroFades, pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const PHOTO = require('../../../assets/welcome/tower-at-dusk.jpg');
/** The photo's own width over height. */
const PHOTO_RATIO = 1376 / 768;
/** How much of what does not fit is cut from the left: the tower and the pool, not the middle of the photo. */
const CROP_FROM_LEFT = 554 / (1433 - 412);
/** How far above the photo's bottom edge the title starts, so the words sit on the fade. */
const TEXT_RISE = 165;
/** The words and button at the normal text size, until they are measured. */
const WORDS_HEIGHT = 248;
/** Narrower than this the second paragraph line would break twice. */
const FULL_LINE_WIDTH = 380;

/** The first thing a new person sees, once. Browsing needs no account, so there is one way on. */
export function Welcome({ onBrowse }: { onBrowse: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [wordsHeight, setWordsHeight] = useState(WORDS_HEIGHT);

  const bottom = Math.max(32, insets.bottom + 16);
  const photoBottom = wordsHeight + bottom - TEXT_RISE;
  const photoHeight = height - photoBottom;
  const photoWidth = Math.max(width, photoHeight * PHOTO_RATIO);

  return (
    <View style={[styles.page, { backgroundColor: c.page }]}>
      <View style={[styles.photo, { bottom: photoBottom }]}>
        <Image
          source={PHOTO}
          accessible
          accessibilityRole="image"
          accessibilityLabel="Apartment tower at dusk with lit balconies above a pool"
          resizeMode="cover"
          style={[styles.image, { width: photoWidth, left: (width - photoWidth) * CROP_FROM_LEFT }]}
        />
        <View style={[styles.fade, styles.topFade]} />
        <View style={[styles.fade, styles.bottomFade]} />
      </View>

      <Text style={[textStyles.heading, styles.name, { color: c.ink, top: insets.top + 20 }]}>Buy N Build</Text>

      <View
        style={[styles.words, { bottom }]}
        onLayout={(event) => setWordsHeight(event.nativeEvent.layout.height)}
      >
        <Text style={[textStyles.display, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale} accessibilityRole="header">
          {'Buy, rent or\nbuild a home'}
        </Text>
        <Text style={[textStyles.body, styles.line, { color: c.inkSoft }]}>
          Homes, materials and services in Hubballi.
          {width < FULL_LINE_WIDTH ? ' ' : '\n'}
          Look around without an account.
        </Text>
        <View style={styles.action}>
          <Button label="Browse homes" onPress={onBrowse} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  photo: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  image: { position: 'absolute', top: 0, height: '100%' },
  fade: { position: 'absolute', left: 0, right: 0, pointerEvents: 'none' },
  topFade: { top: 0, height: heroFades.top.height, experimental_backgroundImage: heroFades.top.image },
  bottomFade: { bottom: 0, height: heroFades.bottom.height, experimental_backgroundImage: heroFades.bottom.image },
  name: { position: 'absolute', left: pageEdge, right: pageEdge },
  words: { position: 'absolute', left: pageEdge, right: pageEdge },
  line: { marginTop: 12 },
  action: { marginTop: 28 },
});
