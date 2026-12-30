import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Photo } from '@/features/ui/Photo';
import { PICTURES } from '@/features/ui/pictures';
import { PlainBag } from '@/features/ui/PlainBag';
import { radius, scale } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The drawing is 232 wide; every part scales with it. */
const s = (drawn: number) => drawn * scale;

/** From the phone's top to where the panel cuts it off. */
export const PHONE_SHOWN = s(438);

/** The phone with the app in it, above "Time for the new app". Decoration only. */
export function PhonePicture() {
  const c = useColors();
  const bar = (width: number, height: number, color: string) => (
    <View
      style={{
        width: s(width),
        height: s(height),
        borderRadius: radius.pill,
        backgroundColor: color,
      }}
    />
  );
  return (
    <View
      style={[styles.phone, { backgroundColor: c.ink }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.screen, { backgroundColor: c.surface }]}>
        <View style={[styles.top, { backgroundColor: c.action }]}>
          <View style={styles.row}>
            {bar(40, 10, c.onAction)}
            {bar(14, 14, c.onAction)}
          </View>
          {bar(188, 24, c.page)}
        </View>
        <View style={styles.home}>
          <View style={[styles.card, { backgroundColor: c.page }]}>
            <Tile height={140}>
              <Photo source={PICTURES.villaBanner} />
            </Tile>
            {bar(106, 10, c.ink)}
            {bar(141, 8, c.raised)}
          </View>
          <View style={styles.pair}>
            <View style={styles.half}>
              <Tile height={72} color={c.tintStrong}>
                <PlainBag width={s(44)} />
              </Tile>
            </View>
            <View style={styles.half}>
              <Tile height={72}>
                <Photo source={PICTURES.masonry} />
              </Tile>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

function Tile({
  height,
  color,
  children,
}: {
  height: number;
  color?: string;
  children: ReactNode;
}) {
  return (
    <View
      style={[
        styles.tile,
        { height: s(height), backgroundColor: color },
        color ? styles.middle : null,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  phone: {
    width: s(232),
    height: s(520),
    padding: s(8),
    borderRadius: s(40),
    borderCurve: 'continuous',
  },
  screen: { flex: 1, overflow: 'hidden', borderRadius: s(32), borderCurve: 'continuous' },
  top: {
    padding: s(14),
    paddingTop: s(22),
    gap: s(12),
    alignItems: 'center',
    borderBottomLeftRadius: s(20),
    borderBottomRightRadius: s(20),
  },
  row: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  home: { padding: s(12), gap: s(10) },
  card: {
    padding: s(8),
    paddingBottom: s(12),
    gap: s(8),
    borderRadius: s(16),
    borderCurve: 'continuous',
  },
  pair: { flexDirection: 'row', gap: s(8) },
  half: { flex: 1 },
  tile: { overflow: 'hidden', borderRadius: s(12), borderCurve: 'continuous' },
  middle: { alignItems: 'center', justifyContent: 'center' },
});
