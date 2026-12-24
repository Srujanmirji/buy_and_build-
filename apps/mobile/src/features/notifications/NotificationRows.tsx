import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Notification } from '@buybuild/contracts/types';
import { Icon } from '@/features/ui/Icon';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { iconForKind, plainBody, whenLabel } from './inbox';

export interface NotificationRowProps {
  item: Notification;
  /** A line above it: every row but the first in its card. */
  isDivided: boolean;
  onPress: () => void;
}

/** New or read is drawn by the chip, so it is said too. */
function spoken(item: Notification, when: string): string {
  return `${item.readAt === null ? 'New. ' : ''}${item.title}. ${plainBody(item.body)} ${when}`;
}

/** The server's title and an icon for its kind: never a person's name or face. */
export function TodayRow({ item, isDivided, onPress }: NotificationRowProps) {
  const c = useColors();
  const when = whenLabel(item.createdAt, new Date());

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken(item, when)}
      style={({ pressed }) => [styles.today, isDivided && [styles.divided, { borderTopColor: c.line }], pressed && styles.pressed]}
    >
      <View style={[styles.square, { backgroundColor: c.properties }]}>
        <Icon name={iconForKind(item.kind)} size={32} color={c.ink} />
      </View>
      <View style={styles.words}>
        <Text style={[textStyles.heading, { color: c.ink }]}>{item.title}</Text>
        <Text style={[textStyles.bodySmall, styles.under, { color: c.ink }]}>{plainBody(item.body)}</Text>
        <View style={styles.meta}>
          {item.readAt === null ? <NewChip /> : null}
          <Text style={[textStyles.note, { color: c.muted }]}>{when}</Text>
        </View>
      </View>
    </Pressable>
  );
}

export function EarlierRow({ item, isDivided, onPress }: NotificationRowProps) {
  const c = useColors();
  const when = whenLabel(item.createdAt, new Date());

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken(item, when)}
      style={({ pressed }) => [styles.earlier, isDivided && [styles.divided, { borderTopColor: c.line }], pressed && styles.pressed]}
    >
      <View style={[styles.plate, { backgroundColor: c.propertiesPale }]}>
        <Icon name={iconForKind(item.kind)} size={22} color={c.ink} />
      </View>
      <View style={styles.words}>
        <View style={styles.titleLine}>
          <Text style={[textStyles.label, styles.title, { color: c.ink }]}>{item.title}</Text>
          {item.readAt === null ? <NewChip /> : null}
        </View>
        {/* A short line keeps the date beside it; a long one sends the date underneath. */}
        <View style={styles.detail}>
          <Text style={[textStyles.note, styles.body, { color: c.muted }]}>{plainBody(item.body)}</Text>
          <Text style={[textStyles.note, styles.date, { color: c.muted }]}>{when}</Text>
        </View>
      </View>
    </Pressable>
  );
}

function NewChip() {
  const c = useColors();
  return (
    <View style={[styles.chip, { backgroundColor: c.properties }]}>
      <Text style={[textStyles.captionStrong, { color: c.ink }]}>New</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  today: { minHeight: minTouch, flexDirection: 'row', gap: 14, paddingVertical: 16 },
  earlier: { minHeight: minTouch, flexDirection: 'row', gap: 14, paddingVertical: 14 },
  divided: { borderTopWidth: 1 },
  square: { width: 64, height: 64, borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  plate: { width: 44, height: 44, borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1 },
  under: { marginTop: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  chip: { minHeight: 28, justifyContent: 'center', paddingHorizontal: 10, borderRadius: radius.badge, borderCurve: 'continuous' },
  titleLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flexShrink: 1 },
  detail: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 8, marginTop: 2 },
  body: { flexShrink: 1 },
  date: { marginLeft: 'auto' },
  pressed: { opacity: 0.75 },
});
