import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { IOS_APP_STORE_ID } from '@/lib/config';
import { displayMaxScale, radius, shadows, textStyles } from '@/lib/theme';
import { storeLink } from '@/lib/updateRequired';
import { useColors } from '@/lib/useColors';
import { HOUSE_FOOT, PhonePicture } from './PhonePicture';

/** The app's Play Store page. An https link, so it opens in a browser on a phone without the Play Store. */
const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=in.buynbuild.app';

/**
 * In place of the whole app once the API has refused this version: nothing else
 * would work. The root layout draws it outside every provider, so it brings its own.
 */
export function UpdateRequired() {
  return (
    <SafeAreaProvider>
      <Page />
    </SafeAreaProvider>
  );
}

function Page() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const link = storeLink(process.env.EXPO_OS, IOS_APP_STORE_ID, PLAY_STORE_URL);
  const [sheetTop, setSheetTop] = useState(0);
  // The house's foot stands on the sheet: the phone is drawn smaller where there is less room.
  const fit = Math.max(0, Math.min(1, (sheetTop - insets.top - 28) / HOUSE_FOOT));
  return (
    <ScrollView style={{ backgroundColor: c.propertiesPale }} contentContainerStyle={styles.page} bounces={false}>
      {fit > 0 ? (
        <View style={[styles.phone, { top: sheetTop - HOUSE_FOOT * fit, transform: [{ scale: fit }] }]}>
          <PhonePicture />
        </View>
      ) : null}
      <View
        style={[styles.sheet, { backgroundColor: c.page, paddingBottom: Math.max(40, insets.bottom + 16) }]}
        onLayout={({ nativeEvent }) => setSheetTop(nativeEvent.layout.y)}
      >
        <View accessible accessibilityRole="alert" style={styles.words}>
          <Text accessibilityRole="header" style={[textStyles.display, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale}>
            Please update
          </Text>
          <Text style={[textStyles.body, { color: c.ink }]}>
            {link
              ? 'This version of Buy N Build no longer works. Install the latest version to carry on.'
              : 'This version of Buy N Build no longer works. Open the App Store, search for Buy N Build and update it.'}
          </Text>
        </View>
        {link ? (
          <View style={styles.button}>
            {/* A phone with nothing to open the link with stays on this page, which already says what to do. */}
            <Button label={link.label} onPress={() => void Linking.openURL(link.url).catch(() => undefined)} />
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'flex-end' },
  phone: { position: 'absolute', left: 0, right: 0, alignItems: 'center', transformOrigin: 'top' },
  sheet: {
    minHeight: 316,
    paddingTop: 34,
    paddingHorizontal: 24,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    boxShadow: shadows.card,
  },
  words: { gap: 12 },
  button: { marginTop: 'auto', paddingTop: 32 },
});
