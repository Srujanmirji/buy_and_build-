import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PhoneField } from '@/features/auth/PhoneField';
import { formatPhone } from '@/features/reveals/contactState';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { useKeyboardCover } from '@/lib/useKeyboardInset';
import { BlockedPage } from './BlockedPage';
import { ChangeNumberCodeSheet } from './ChangeNumberCodeSheet';
import { ChangeNumberDone } from './ChangeNumberDone';
import { asksForSupport } from './phoneChange';
import { useAccountBlock } from './useAccountBlock';
import { usePhoneChange } from './usePhoneChange';

const LIFT = 88;
const NEXT: { icon: IconName; text: string }[] = [
  {
    icon: 'message',
    text: 'We text a 6-digit code to the number you have now, then one to the new number.',
  },
  {
    icon: 'user',
    text: 'You sign in with the new number from then on. Other devices are signed out.',
  },
  { icon: 'home', text: 'Your listings, leads and saved homes stay on this account.' },
];

/** Change your number, a page of one thing. The route guard signs a guest in first. */
export function ChangeNumber() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const keyboard = useKeyboardCover();
  const { user, uncheckedReason } = useSession();
  const block = useAccountBlock();
  const change = usePhoneChange();
  const { isScrolled, scrolling } = useScrolled();

  if (user && change.step === 'done') return <ChangeNumberDone phone={user.phone} />;
  if (block) return <BlockedPage block={block} leading="back" />;

  return (
    <View style={[styles.fill, { backgroundColor: c.page }]}>
      <ScrollView
        {...scrolling}
        style={{ marginBottom: keyboard }}
        contentContainerStyle={{ paddingBottom: 24 + bottomInset }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
      >
        <ScreenHeader
          tone="properties"
          leading="back"
          title="Change your number"
          overlap={user ? LIFT : 0}
        >
          {user ? (
            <View accessible>
              <Text style={[textStyles.bodySmall, { color: c.ink }]}>Your number now</Text>
              <Text style={[textStyles.title, { color: c.ink }]}>{formatPhone(user.phone)}</Text>
            </View>
          ) : null}
        </ScreenHeader>

        {!user ? (
          uncheckedReason !== null ? (
            <SessionUnchecked />
          ) : null
        ) : (
          <View
            style={{ paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }}
          >
            <OverlapCard lift={LIFT}>
              <PhoneField
                label="New mobile number"
                phone={change.phone}
                onChange={change.setPhone}
                onSubmit={change.sendCode}
                isEditable={!change.isSending}
                isAutoFocused={false}
              />
              {change.step === 'phone' && change.error !== '' ? (
                <View style={styles.error}>
                  <Text
                    style={[textStyles.noteStrong, { color: c.danger }]}
                    accessibilityRole="alert"
                    accessibilityLiveRegion="polite"
                  >
                    {change.error}
                  </Text>
                  {asksForSupport(change.error) ? (
                    <TextLink label="Help and support" onPress={() => router.push('/support')} />
                  ) : null}
                </View>
              ) : null}
              <View style={styles.action}>
                <Button
                  label="Send code"
                  onPress={change.sendCode}
                  isLoading={change.step === 'phone' && change.isSending}
                />
              </View>
            </OverlapCard>

            <Text
              style={[textStyles.heading, styles.title, { color: c.ink }]}
              accessibilityRole="header"
            >
              What happens next
            </Text>
            <View style={[styles.list, { borderColor: c.line }]}>
              {NEXT.map((row, index) => (
                <View
                  key={row.icon}
                  style={[styles.row, index > 0 && [styles.line, { borderTopColor: c.line }]]}
                >
                  <View style={[styles.plate, { backgroundColor: c.propertiesPale }]}>
                    <Icon name={row.icon} size={22} color={c.ink} />
                  </View>
                  <Text style={[textStyles.body, styles.words, { color: c.ink }]}>{row.text}</Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="properties" />
      <ChangeNumberCodeSheet change={change} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  error: { marginTop: 10 },
  action: { marginTop: 16 },
  title: { marginTop: 32, marginBottom: 12 },
  list: {
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 18 },
  line: { borderTopWidth: 1 },
  plate: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  words: { flex: 1 },
});
