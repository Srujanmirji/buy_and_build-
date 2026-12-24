import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { IOS_APP_STORE_ID } from '@/lib/config';
import { radius, shadows, textStyles } from '@/lib/theme';
import { storeLink } from '@/lib/updateRequired';
import { useColors } from '@/lib/useColors';
import { PhonePicture } from './PhonePicture';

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
  return (
    <ScrollView style={{ backgroundColor: c.propertiesPale }} contentContainerStyle={styles.page} bounces={false}>
      <View style={[styles.phone, { top: insets.top + 28 }]}>
        <PhonePicture />
      </View>
      <View style={[styles.sheet, { backgroundColor: c.page, paddingBottom: Math.max(40, insets.bottom + 16) }]}>
        <View accessible accessibilityRole="alert" style={styles.words}>
          <Text accessibilityRole="header" style={[textStyles.display, { color: c.ink }]}>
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
  phone: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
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
