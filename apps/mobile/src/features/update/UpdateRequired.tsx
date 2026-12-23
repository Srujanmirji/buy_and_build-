import { Linking, StyleSheet, View } from 'react-native';
import { ScreenState } from '@/features/ui/ScreenState';
import { useColors } from '@/lib/useColors';

/** The app's Play Store page. An https link, so it opens in a browser on a phone without the Play Store. */
const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=in.buynbuild.app';

/** In place of the whole app once the API has refused this version: nothing else would work. */
export function UpdateRequired() {
  const c = useColors();
  const isAndroid = process.env.EXPO_OS === 'android';
  return (
    <View style={[styles.page, { backgroundColor: c.page }]}>
      <ScreenState
        kind="error"
        title="Please update"
        message="This version of Buy N Build no longer works. Install the latest version to carry on."
        action={isAndroid ? { label: 'Open the Play Store', onPress: () => void Linking.openURL(PLAY_STORE_URL) } : undefined}
      />
    </View>
  );
}

const styles = StyleSheet.create({ page: { flex: 1 } });
