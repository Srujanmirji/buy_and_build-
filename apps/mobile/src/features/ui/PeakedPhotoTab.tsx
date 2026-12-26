import { StyleSheet, View } from 'react-native';
import { PhotoLabel } from '@/features/ui/PhotoLabel';

/** A white pill on the foot of a photo, saying what the home is: "For sale", "Sold". */
export function PeakedPhotoTab({ label, bottom = 10 }: { label: string; bottom?: number }) {
  return (
    <View style={[styles.tab, { bottom }]}>
      <PhotoLabel label={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  tab: { position: 'absolute', left: 10, pointerEvents: 'none' },
});
