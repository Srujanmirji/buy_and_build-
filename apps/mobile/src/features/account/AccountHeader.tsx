import { router } from 'expo-router';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { SessionUser } from '@buybuild/contracts/types';
import { formatPhoneUnbroken } from '@/features/reveals/contactState';
import { Button } from '@/features/ui/Button';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { TextLink } from '@/features/ui/TextLink';
import { isOffline } from '@/lib/network';
import { displayMaxScale, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { Initial } from './Initial';
import { useProfile } from './useProfile';

/**
 * Name and number, from the session until `/v1/auth/me` answers. Without an
 * answer they still show, and a line says why they can't be edited.
 */
export function AccountHeader({ user }: { user: SessionUser }) {
  const c = useColors();
  const profile = useProfile(user.id);
  const { data, error } = profile;
  const name = (data ?? user).fullName;
  // With large text the picture and Edit leave the number too little room beside them.
  const isStacked = useWindowDimensions().fontScale > stackFromScale;

  return (
    <ScreenHeader>
      <View style={[styles.row, isStacked && styles.stacked]}>
        <Initial name={name} fill={c.page} />
        <View style={!isStacked && styles.words}>
          <Text style={[textStyles.headline, { color: c.onHeader }]} accessibilityRole="header" maxFontSizeMultiplier={displayMaxScale}>
            {name || 'Add your name'}
          </Text>
          <Text style={[textStyles.body, { color: c.onHeader }]}>{formatPhoneUnbroken(user.phone)}</Text>
        </View>
        <Button label="Edit" accessibilityLabel="Edit profile" variant="dark" size="pill" disabled={!data} onPress={() => router.push('/profile')} />
      </View>
      {error && !data ? (
        <View>
          <Text style={[textStyles.body, { color: c.onHeader }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
            {isOffline(error) ? 'You’re offline. Editing your details needs a connection.' : `Couldn’t load your profile. ${error.message}`}
          </Text>
          <TextLink label="Try again" isOnHeader onPress={() => void profile.refetch()} />
        </View>
      ) : null}
    </ScreenHeader>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 8 },
  words: { flex: 1, minWidth: 0 },
  stacked: { flexDirection: 'column', alignItems: 'flex-start' },
});
