import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { pageEdge } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface SessionCheckProps {
  /** Why the saved sign-in could not be checked, from the session: "You seem to be offline. …". */
  reason: string | null;
  isChecking: boolean;
  onTryAgain: () => void;
  onSignOut: () => void;
  /** Only where the screen has no Back of its own. */
  onBack?: () => void;
}

/** "Couldn’t check your sign-in": a blue house with a locked door. Never offers Sign in, because nobody was signed out. */
export function SessionCheck({ reason, isChecking, onTryAgain, onSignOut, onBack }: SessionCheckProps) {
  return (
    <View style={styles.page}>
      {onBack ? (
        <View style={styles.back}>
          <RoundIconButton icon="chevronLeft" label="Back" variant="onPage" onPress={onBack} />
        </View>
      ) : null}
      <HousePanel
        tone="properties"
        isAlert
        title={'Couldn’t check\nyour sign-in'}
        message={`Your sign-in is still saved on this phone. ${reason ?? ''}`.trim()}
        art={<Door />}
      >
        <Button label={isChecking ? 'Checking…' : 'Try again'} onPress={onTryAgain} isLoading={isChecking} />
        <Button label="Sign out" variant="secondary" onPress={onSignOut} />
      </HousePanel>
    </View>
  );
}

/** The drawn front door and its keyhole. Decoration only. */
function Door() {
  const c = useColors();
  return (
    <View style={styles.door} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={180} height={214} viewBox="0 0 180 214">
        <Path d="M26 200V40a26 26 0 0 1 26-26h76a26 26 0 0 1 26 26v160z" fill={c.page} />
        <Path d="M38 200V42a16 16 0 0 1 16-16h72a16 16 0 0 1 16 16v158z" fill={c.ink} />
        <Rect x={54} y={44} width={72} height={54} rx={8} fill={c.properties} />
        <Path d="M90 44v54M54 71h72" stroke={c.ink} strokeWidth={4} />
        <Rect x={54} y={114} width={46} height={70} rx={8} fill={c.page} opacity={0.14} />
        <Circle cx={122} cy={134} r={9} fill={c.page} />
        <Path d="M122 138l-4 18h8z" fill={c.page} />
        <Rect x={10} y={200} width={160} height={12} rx={4} fill={c.page} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { alignSelf: 'stretch', paddingHorizontal: pageEdge, paddingTop: 20, paddingBottom: 24, gap: 20 },
  back: { flexDirection: 'row' },
  door: { marginTop: 24 },
});
