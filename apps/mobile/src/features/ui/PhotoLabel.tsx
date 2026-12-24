import { StyleSheet, Text, View } from 'react-native';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface PhotoLabelProps {
  label: string;
}

/** Words on a photo sit on a solid white plate, so any photo is safe behind them. The parent places it. */
export function PhotoLabel({ label }: PhotoLabelProps) {
  const c = useColors();
  return (
    <View style={[styles.plate, { backgroundColor: c.overPhoto }]}>
      <Text style={[textStyles.labelSmall, { color: c.ink }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  plate: { alignSelf: 'flex-start', maxWidth: '100%', paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.segment, borderCurve: 'continuous' },
});
