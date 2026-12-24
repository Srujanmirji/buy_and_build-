import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { CutOut } from '@/features/ui/CutOut';
import { HousePanel } from '@/features/ui/HousePanel';
import type { PictureName } from '@/features/ui/pictures';
import { radius, scale } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The space above the tray (32) and a little way into it. */
const UNDER_TRAY = 72;

interface DoneHouseProps {
  title: string;
  message: string;
  cut: PictureName;
  /** The cut-out's height as drawn; the white tray covers its foot. */
  cutHeight: number;
  /** Negative: how far the cut-out runs on under what follows it. */
  overlap: number;
  /** The buttons in the tray. */
  children: ReactNode;
}

/** Something worked: the green house, a tick, the person, and the way on in a white tray. */
export function DoneHouse({ title, message, cut, cutHeight, overlap, children }: DoneHouseProps) {
  const c = useColors();
  const room = (cutHeight + overlap) * scale;
  // Past the actions' own space and on into the tray, so nothing shows under it.
  const shown = room + UNDER_TRAY;
  return (
    <HousePanel
      tone="services"
      icon="check"
      title={title}
      isTitleWide
      message={message}
      art={
        <View style={[styles.art, { height: shown, marginBottom: room - shown }]}>
          <CutOut name={cut} height={cutHeight * scale} />
        </View>
      }
    >
      <View style={[styles.tray, { backgroundColor: c.page }]}>{children}</View>
    </HousePanel>
  );
}

const styles = StyleSheet.create({
  art: { overflow: 'hidden' },
  // Out to 10 from the house's walls.
  tray: {
    marginHorizontal: -14,
    marginBottom: -14,
    padding: 10,
    gap: 8,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
});
