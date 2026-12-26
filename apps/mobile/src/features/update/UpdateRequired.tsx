import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { NoteLine } from '@/features/account/NoteLine';
import { Button } from '@/features/ui/Button';
import { Logo } from '@/features/welcome/Logo';
import { IOS_APP_STORE_ID } from '@/lib/config';
import { displayMaxScale, pageEdge, radius, textStyles } from '@/lib/theme';
import { storeLink } from '@/lib/updateRequired';
import { useColors } from '@/lib/useColors';
import { PHONE_SHOWN, PhonePicture } from './PhonePicture';

/** The app's Play Store page. An https link, so it opens in a browser on a phone without the Play Store. */
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=in.buynbuild.app';
/** The logo's height over the phone, with the space around it. */
const LOGO_ROOM = 72;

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
  // The panel cuts the phone off: it is drawn smaller where there is less room.
  const fit = Math.max(0, Math.min(1, (sheetTop - insets.top - LOGO_ROOM) / PHONE_SHOWN));
  return (
    <ScrollView
      style={{ backgroundColor: c.tint }}
      contentContainerStyle={styles.page}
      bounces={false}
    >
      {fit > 0 ? (
        <View style={[styles.logo, { top: insets.top + 16 }]}>
          <Logo width={88} color={c.ink} />
        </View>
      ) : null}
      {fit > 0 ? (
        <View
          style={[styles.phone, { top: sheetTop - PHONE_SHOWN * fit, transform: [{ scale: fit }] }]}
        >
          <PhonePicture />
        </View>
      ) : null}
      <View
        style={[
          styles.sheet,
          { backgroundColor: c.page, paddingBottom: Math.max(32, insets.bottom + 16) },
        ]}
        onLayout={({ nativeEvent }) => setSheetTop(nativeEvent.layout.y)}
      >
        <View accessible accessibilityRole="alert" style={styles.words}>
          <Text
            accessibilityRole="header"
            style={[textStyles.display, { color: c.ink }]}
            maxFontSizeMultiplier={displayMaxScale}
          >
            Time for the new app
          </Text>
          <Text style={[textStyles.body, { color: c.ink }]}>
            {link
              ? 'This version has stopped working. Get the newest one to carry on. It is free.'
              : 'This version has stopped working. Open the App Store, search for Buy N Build and update it.'}
          </Text>
        </View>
        <View style={styles.lines}>
          <NoteLine icon="heart" text="Your saved homes stay" />
          <NoteLine icon="user" text="You stay signed in" />
        </View>
        {link ? (
          <View style={styles.button}>
            {/* A phone with nothing to open the link with stays on this page, which already says what to do. */}
            <Button
              label="Update now"
              accessibilityHint={link.label}
              onPress={() => void Linking.openURL(link.url).catch(() => undefined)}
            />
            <Text style={[textStyles.note, styles.centre, { color: c.muted }]}>
              {`Opens ${process.env.EXPO_OS === 'ios' ? 'the App Store' : 'Google Play'}. Wi-Fi is best for this.`}
            </Text>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'flex-end' },
  logo: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  phone: { position: 'absolute', left: 0, right: 0, alignItems: 'center', transformOrigin: 'top' },
  sheet: {
    paddingTop: 26,
    paddingHorizontal: pageEdge,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderCurve: 'continuous',
  },
  words: { gap: 10 },
  lines: { marginTop: 18, gap: 16 },
  button: { marginTop: 22, gap: 10 },
  centre: { textAlign: 'center' },
});
