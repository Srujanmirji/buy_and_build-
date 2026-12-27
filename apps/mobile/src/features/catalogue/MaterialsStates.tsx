import { StyleSheet, View } from 'react-native';
import { OPENS_IN_BROWSER, openSitePage } from '@/features/account/legalLinks';
import { ScreenState } from '@/features/ui/ScreenState';
import { isOffline } from '@/lib/network';
import { radius, scale } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { HomeOrHand } from './HomeExtras';
import { TintCard } from './TintCard';

const THREE = [0, 1, 2];

/** The Materials home while it loads: still blocks where the prices, groups and cards will be. */
export function MaterialsLoading() {
  const c = useColors();
  const block = (width: number | `${number}%`, height: number, marginTop = 0) => (
    <View style={[styles.block, { width, height, marginTop, backgroundColor: c.raised }]} />
  );
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading materials">
      <View style={[styles.yard, { backgroundColor: c.tint }]} />
      {block(150, 20, 20)}
      {[0, 1].map((row) => (
        <View key={row} style={styles.row}>
          {THREE.map((tile) => (
            <View key={tile} style={[styles.card, { backgroundColor: c.page }]}>
              {block('100%', 84 * scale)}
              {block('70%', 12, 10)}
            </View>
          ))}
        </View>
      ))}
      {block(180, 20, 20)}
      <View style={styles.row}>
        {[0, 1].map((tile) => (
          <View key={tile} style={[styles.card, { backgroundColor: c.page }]}>
            {block('100%', 138 * scale)}
            {block('80%', 14, 10)}
            {block('56%', 12, 8)}
            {block('100%', 48, 12)}
          </View>
        ))}
      </View>
    </View>
  );
}

/** Nothing listed at all: ways to other parts of the app, and to be the first shop. */
export function MaterialsEmpty({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.states}>
      <ScreenState
        kind="empty"
        icon="shop"
        title="Nothing on the shelves yet"
        message="No materials are listed yet. Look again in a day or two."
        action={{ label: 'Check again', onPress: onRetry, isRetry: true }}
      />
      <HomeOrHand title="Meanwhile" />
      <TintCard title="Do you run a shop?" detail={OPENS_IN_BROWSER} action={{ label: 'List it', onPress: () => openSitePage('/seller') }} />
    </View>
  );
}

export function MaterialsProblem({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const isUnsent = isOffline(error);
  return (
    // A box of its own keeps it at the top, under the bricks, as "Nothing on the shelves yet" is.
    <View>
    <ScreenState
      kind={isUnsent ? 'offline' : 'error'}
      title={isUnsent ? 'You seem to be offline' : 'We could not load materials'}
      message={isUnsent ? 'Check your internet, then try again.' : error.message}
      action={{ label: 'Try again', onPress: onRetry }}
    />
    </View>
  );
}

const styles = StyleSheet.create({
  states: { gap: 20 },
  block: { maxWidth: '100%', borderRadius: radius.control, borderCurve: 'continuous' },
  yard: { height: 236, borderRadius: radius.card, borderCurve: 'continuous' },
  row: { marginTop: 10, flexDirection: 'row', gap: 10 },
  card: { flex: 1, padding: 8, borderRadius: radius.card, borderCurve: 'continuous' },
});
