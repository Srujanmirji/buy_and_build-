import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Notification } from '@buybuild/contracts/types';
import { Badge } from '@/features/ui/Badge';
import { Icon } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { iconForKind, plainBody, whenLabel } from './inbox';

interface NotificationRowProps {
  item: Notification;
  /** A line above it: every row but the first in its card. */
  isDivided: boolean;
  onPress: () => void;
}

/** The server's title and an icon for its kind: never a person's name or face. */
export function NotificationRow({ item, isDivided, onPress }: NotificationRowProps) {
  const c = useColors();
  const when = whenLabel(item.createdAt, new Date());
  const isNew = item.readAt === null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      // New or read is drawn by the tag, so it is said too.
      accessibilityLabel={`${isNew ? 'New. ' : ''}${item.title}. ${plainBody(item.body)} ${when}`}
      style={({ pressed }) => [
        styles.row,
        isDivided && [styles.divided, { borderTopColor: c.line }],
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.circle, { backgroundColor: isNew ? c.tint : c.surface }]}>
        <Icon name={iconForKind(item.kind)} size={21} color={c.ink} />
      </View>
      <View style={styles.words}>
        <View style={styles.titleLine}>
          <Text style={[textStyles.rowTitle, styles.title, { color: c.ink }]}>{item.title}</Text>
          {isNew ? <Badge label="New" tone="tint" /> : null}
        </View>
        <Text style={[textStyles.body, { color: c.muted }]}>{plainBody(item.body)}</Text>
        <Text style={[textStyles.note, { color: c.muted }]}>{when}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, paddingVertical: 14 },
  divided: { borderTopWidth: 1 },
  circle: { width: 42, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, gap: 2 },
  titleLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  title: { flex: 1 },
  pressed: { opacity: 0.75 },
});
