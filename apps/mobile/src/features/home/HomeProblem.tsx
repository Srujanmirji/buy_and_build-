import { StyleSheet, View } from 'react-native';
import { CutOut } from '@/features/ui/CutOut';
import { ScreenState } from '@/features/ui/ScreenState';
import { TIMEOUT_MESSAGE, isOffline } from '@/lib/network';
import { scale } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The house drawn 340 wide. */
const HOUSE_HEIGHT = 188 * scale;

export interface HomeProblemProps {
  error: Error;
  onRetry: () => void;
  /** The tab bar's room, kept inside the blue so the colour runs under the bar. */
  bottom: number;
}

/** Home with nothing to show: offline or failed, a white house on the section's blue. */
export function HomeProblem({ error, onRetry, bottom }: HomeProblemProps) {
  const c = useColors();
  const action = { label: 'Try again', onPress: onRetry };

  return (
    <View style={[styles.ground, { backgroundColor: c.properties, paddingBottom: bottom }]}>
      {/* The extra box keeps the house at the top: ScreenState centres itself in a column it can grow in. */}
      <View>
        {isOffline(error) ? (
          <ScreenState
            kind="offline"
            isOnColour
            title="You seem to be offline"
            message="Check your connection and try again."
            art={<HouseOnGround />}
            action={action}
          />
        ) : (
          <ScreenState
            kind="error"
            isOnColour
            title="Couldn’t load homes"
            message={error.message === TIMEOUT_MESSAGE ? TIMEOUT_MESSAGE : 'Something went wrong. Try again in a moment.'}
            action={action}
          />
        )}
      </View>
    </View>
  );
}

/** The house standing on a navy line that runs wall to wall. */
function HouseOnGround() {
  const c = useColors();
  return (
    <View style={styles.art}>
      <CutOut name="houseCut" height={HOUSE_HEIGHT} />
      <View style={[styles.line, { backgroundColor: c.ink }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  ground: { flexGrow: 1 },
  // Out to the walls of the panel, which pads its contents by 24, and down to 16 above the button.
  art: { alignSelf: 'stretch', marginTop: 25, marginHorizontal: -24, marginBottom: -16 },
  line: { height: 3 },
});
