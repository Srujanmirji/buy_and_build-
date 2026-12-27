import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface TintCardProps {
  title: string;
  detail?: string;
  icon?: IconName;
  /** A dark button beside the words, going under them when there is no room. */
  action?: { label: string; onPress: () => void };
  children?: ReactNode;
}

/** A note on the section's tint among the white cards. */
export function TintCard({ title, detail, icon, action, children }: TintCardProps) {
  const c = useColors();
  return (
    <View style={[styles.card, { backgroundColor: c.tint }]}>
      <View style={styles.row}>
        {icon ? <Icon name={icon} size={22} color={c.accent} /> : null}
        <View style={styles.words}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
          {detail ? <Text style={[textStyles.body, { color: c.ink }]}>{detail}</Text> : null}
        </View>
        {action ? <Button label={action.label} variant="dark" size="small" onPress={action.onPress} /> : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 12, borderRadius: radius.card, borderCurve: 'continuous' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 170, gap: 2 },
});
