import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { SessionUser } from '@buybuild/contracts/types';
import { formatPhone } from '@/features/reveals/contactState';
import { Icon } from '@/features/ui/Icon';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { TextLink } from '@/features/ui/TextLink';
import { isOffline } from '@/lib/network';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useProfile } from './useProfile';

/** How far the tint runs below "Your activity", for the My listings card to sit on. */
export const HEADER_OVERLAP = 88;
export const CARD_LIFT = 96;

/**
 * Name and number, from the session until `/v1/auth/me` answers. Without an
 * answer they still show, and a line says why they can't be edited.
 */
export function AccountHeader({ user }: { user: SessionUser }) {
  const c = useColors();
  const profile = useProfile(user.id);
  const { data, error } = profile;

  return (
    <ScreenHeader
      tone="properties"
      top={16}
      title={(data ?? user).fullName || 'Add your name'}
      subtitle={formatPhone(user.phone)}
      right={<EditButton isDisabled={!data} />}
      overlap={HEADER_OVERLAP}
    >
      {error && !data ? (
        <View>
          <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
            {isOffline(error) ? 'You’re offline. Editing your details needs a connection.' : `Couldn’t load your profile. ${error.message}`}
          </Text>
          <TextLink label="Try again" onPress={() => void profile.refetch()} />
        </View>
      ) : null}
      <Text style={[textStyles.heading, styles.section, { color: c.ink }]} accessibilityRole="header">
        Your activity
      </Text>
    </ScreenHeader>
  );
}

function EditButton({ isDisabled }: { isDisabled: boolean }) {
  const c = useColors();
  const color = isDisabled ? c.muted : c.ink;
  return (
    <Pressable
      onPress={() => router.push('/profile')}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel="Edit profile"
      accessibilityState={{ disabled: isDisabled }}
      style={({ pressed }) => [styles.edit, { backgroundColor: c.page }, pressed && styles.pressed]}
    >
      <Icon name="pencil" size={20} color={color} />
      <Text style={[textStyles.labelSmall, { color }]}>Edit profile</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 8 },
  edit: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  pressed: { transform: [{ scale: 0.97 }] },
});
