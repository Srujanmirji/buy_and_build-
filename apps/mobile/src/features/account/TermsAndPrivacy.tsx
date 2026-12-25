import { StyleSheet, View } from 'react-native';
import { TextLink } from '@/features/ui/TextLink';
import { OPENS_IN_BROWSER, openSitePage } from './legalLinks';

/** Terms and Privacy side by side, on sign-in and Premium. */
export function TermsAndPrivacy() {
  return (
    <View style={styles.row}>
      <TextLink label="Terms of use" variant="low" role="link" accessibilityHint={OPENS_IN_BROWSER} onPress={() => openSitePage('/terms')} />
      <TextLink label="Privacy policy" variant="low" role="link" accessibilityHint={OPENS_IN_BROWSER} onPress={() => openSitePage('/privacy')} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 24 },
});
