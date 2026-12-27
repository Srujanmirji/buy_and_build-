import { StyleSheet, Text, View } from 'react-native';
import { fonts, radius, textStyles, tileLabelMaxScale } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface PhotoLabelProps {
  label: string;
  /** A bold first part before the label: "Cover" in "Cover, exterior". The label is then regular, and carries its own comma or space. */
  lead?: string;
}

/** Words on a photo sit on a solid white plate, so any photo is safe behind them. The parent places it. */
export function PhotoLabel({ label, lead }: PhotoLabelProps) {
  const c = useColors();
  return (
    <View style={[styles.plate, { backgroundColor: c.overPhoto }]}>
      <Text
        style={[lead ? textStyles.bodySmall : textStyles.labelSmall, { color: c.ink }]}
        maxFontSizeMultiplier={tileLabelMaxScale}
      >
        {lead ? <Text style={styles.lead}>{lead}</Text> : null}
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  lead: { fontFamily: fonts.bold },
  plate: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
});
