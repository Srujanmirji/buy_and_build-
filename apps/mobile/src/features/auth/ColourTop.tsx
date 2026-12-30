import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isCramped } from '@/features/account/layoutRules';
import { CutOut } from '@/features/ui/CutOut';
import { HeaderStatusBar } from '@/features/ui/HeaderStatusBar';
import type { PictureName } from '@/features/ui/pictures';
import { HeaderButton } from '@/features/ui/ScreenHeader';
import { displayMaxScale, pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
/** How far the colour reaches above an iPhone's scroll view, so that pulling it down shows no white. */
const BOUNCE = 600;
const PERSON_HEIGHT = 160;
const PICTURE_HEIGHT = 94 * scale;

export interface ColourTopProps {
  leading?: 'back' | 'close';
  onLeading?: () => void;
  title: string;
  message?: string;
  /** A cut-out at the right of the words. */
  picture?: PictureName;
  /** At the right in place of a picture. */
  right?: ReactNode;
}

/**
 * The tall top of sign-in, Premium and Account signed out: a large title and a
 * line on the main colour, a picture beside them. `ScreenHeader` is white
 * outside the three sections; this is coloured everywhere.
 */
export function ColourTop({ leading, onLeading = goBack, title, message, picture, right }: ColourTopProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  // iPhone already insets a scroll view below the status bar, so the colour has to reach up over it.
  const isInset = process.env.EXPO_OS === 'ios';
  const bleed = isInset ? insets.top + BOUNCE : 0;
  // Cut at the waist, so she stands on the colour's own edge.
  const isPerson = picture === 'engineerCut';
  return (
    <View
      style={[
        styles.top,
        {
          backgroundColor: c.action,
          marginTop: -bleed,
          paddingTop: bleed + (isInset ? 0 : insets.top) + 8,
          paddingLeft: pageEdge + insets.left,
          paddingRight: pageEdge + insets.right,
        },
      ]}
    >
      <HeaderStatusBar isOnAction />
      {leading ? (
        <View style={styles.leading}>
          <HeaderButton
            icon={leading === 'back' ? 'chevronLeft' : 'close'}
            label={leading === 'back' ? 'Back' : 'Close'}
            color={c.onAction}
            onPress={onLeading}
          />
        </View>
      ) : null}
      <View style={[styles.row, !leading && styles.first]}>
        <View style={styles.words}>
          <Text style={[textStyles.headline, { color: c.onAction }]} accessibilityRole="header" maxFontSizeMultiplier={displayMaxScale}>
            {title}
          </Text>
          {message ? <Text style={[textStyles.body, { color: c.onAction }]}>{message}</Text> : null}
        </View>
        {picture && !isCramped(width, fontScale) ? (
          <View style={[styles.picture, isPerson && styles.person]}>
            <CutOut name={picture} height={isPerson ? PERSON_HEIGHT : PICTURE_HEIGHT} />
          </View>
        ) : null}
        {right}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { paddingBottom: 20, borderBottomLeftRadius: radius.sheet, borderBottomRightRadius: radius.sheet, borderCurve: 'continuous' },
  // Pulled out so the arrow, not the space around it, lines up with the title.
  leading: { marginLeft: -12, alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  first: { paddingTop: 12 },
  words: { flex: 1, minWidth: 0, gap: 4 },
  picture: { width: '44%' },
  person: { width: '36%', alignSelf: 'flex-end', marginBottom: -20, marginTop: -48 },
});
