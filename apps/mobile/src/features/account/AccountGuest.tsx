import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { CutOut } from '@/features/ui/CutOut';
import { HousePanel } from '@/features/ui/HousePanel';
import { Icon, type IconName } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const REASONS: readonly { icon: IconName; label: string }[] = [
  { icon: 'phone', label: 'Contact owners' },
  { icon: 'heart', label: 'Save homes' },
  { icon: 'tag', label: 'Post a property' },
];
/** How far the card reaches up over the villa. */
const LIFT = 30;
/** Drawn space above the deleted panel's button (beyond the panel's own) and above its house. */
const ABOVE_BUTTON = 20;
const ABOVE_HOUSE = 67;

export interface AccountGuestProps {
  title: string;
  message: string;
  onSignIn: () => void;
  /** Just after deleting the account: the same words in a blue house. */
  isDeleted?: boolean;
}

/** Account, signed out: what an account is for, and the way in. */
export function AccountGuest({ title, message, onSignIn, isDeleted = false }: AccountGuestProps) {
  if (isDeleted) return <Deleted title={title} message={message} onSignIn={onSignIn} />;
  return (
    <View>
      <ScreenHeader tone="properties" top={12} title={title} subtitle={message}>
        <View style={styles.villaGround}>
          <View style={styles.villa}>
            <CutOut name="villaCut" height={200 * scale} />
          </View>
        </View>
      </ScreenHeader>
      <Reasons onSignIn={onSignIn} />
    </View>
  );
}

function Reasons({ onSignIn }: { onSignIn: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }}>
      <OverlapCard lift={LIFT}>
        <Button label="Sign in" onPress={onSignIn} />
        <Text style={[textStyles.heading, styles.heading, { color: c.ink }]} accessibilityRole="header">
          With an account you can
        </Text>
        {REASONS.map((reason, index) => (
          <View key={reason.label} style={[styles.reason, index > 0 && [styles.line, { borderTopColor: c.line }]]}>
            <View style={[styles.plate, { backgroundColor: c.properties }]}>
              <Icon name={reason.icon} size={22} color={c.ink} />
            </View>
            <Text style={[textStyles.rowTitle, styles.label, { color: c.ink }]}>{reason.label}</Text>
          </View>
        ))}
      </OverlapCard>
    </View>
  );
}

function Deleted({ title, message, onSignIn }: Omit<AccountGuestProps, 'isDeleted'>) {
  const insets = useSafeAreaInsets();
  // iPhone's scroll view already starts below the status bar.
  const underClock = process.env.EXPO_OS === 'ios' ? 0 : insets.top;
  return (
    <View style={[styles.deleted, { paddingTop: underClock + 20 }]}>
      <HousePanel tone="properties" title={title} message={message} isAlert>
        <View style={styles.signIn}>
          <Button label="Sign in" onPress={onSignIn} />
        </View>
        <View style={styles.house}>
          <CutOut name="houseCut" height={215 * scale} />
        </View>
      </HousePanel>
    </View>
  );
}

const styles = StyleSheet.create({
  // Cancels the tint's own foot, so the villa stands on the edge of it.
  villaGround: { height: 210 * scale, marginBottom: -24 },
  villa: { position: 'absolute', bottom: 0, right: -34 * scale, width: 390 * scale },
  heading: { marginTop: 20, marginBottom: 4 },
  reason: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 14 },
  line: { borderTopWidth: 1 },
  plate: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control, borderCurve: 'continuous' },
  label: { flex: 1 },
  // The legal card below adds 16 of the drawn 20.
  deleted: { paddingHorizontal: pageEdge, paddingBottom: 4 },
  signIn: { marginTop: ABOVE_BUTTON * scale },
  // Wider than the panel's words and past its foot, as drawn; the panel cuts it off.
  house: { marginTop: ABOVE_HOUSE * scale, marginHorizontal: -32, marginBottom: -46 },
});
