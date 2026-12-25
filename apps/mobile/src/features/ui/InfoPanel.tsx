import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { toneColors, type SectionTone } from '@/features/ui/tone';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface InfoPanelProps {
  title?: string;
  message?: string;
  /** In a white square at the left. */
  icon?: IconName;
  tone?: SectionTone;
  children?: ReactNode;
}

/** A tinted panel that explains something: "Talk to the owner". */
export function InfoPanel({ title, message, icon, tone = 'properties', children }: InfoPanelProps) {
  const c = useColors();
  return (
    <View style={[styles.panel, { backgroundColor: toneColors(tone).pale }]}>
      {icon ? (
        <View style={[styles.plate, { backgroundColor: c.page }]}>
          <Icon name={icon} size={24} color={c.ink} />
        </View>
      ) : null}
      <View style={styles.words}>
        {title ? (
          <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
            {title}
          </Text>
        ) : null}
        {message ? <Text style={[textStyles.bodySmall, { color: c.ink }]}>{message}</Text> : null}
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 18,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  plate: {
    width: 56,
    height: 56,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1, gap: 6 },
});
