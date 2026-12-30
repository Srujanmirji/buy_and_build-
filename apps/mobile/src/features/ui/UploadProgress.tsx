import { StyleSheet, Text, View } from 'react-native';
import { TextLink } from '@/features/ui/TextLink';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** How far an upload has got, with Cancel while there is still something to stop. */
export function UploadProgress({ percent, onCancel }: { percent: number; onCancel: () => void }) {
  const c = useColors();
  return (
    <View style={styles.row}>
      <View
        style={styles.words}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Uploading"
        accessibilityValue={{ min: 0, max: 100, now: percent }}
      >
        <Text style={[textStyles.caption, { color: c.muted }]}>
          {percent < 100 ? `Uploading ${percent}%` : 'Finishing the upload…'}
        </Text>
      </View>
      {percent < 100 ? <TextLink label="Cancel upload" onPress={onCancel} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
  },
  words: { flexShrink: 1 },
});
