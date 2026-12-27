import { StyleSheet, Text, View } from 'react-native';
import type { PgRoomCard } from '@buybuild/utils/listing-highlights';
import { Badge } from '@/features/ui/Badge';
import { FactRows } from '@/features/ui/FactRows';
import { Icon } from '@/features/ui/Icon';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { Fact, RuleMark } from './detailModel';
import { Section } from './parts';

/** A PG's kinds of room with the rent of a bed in each, then what else is paid. */
export function PgRooms({ rooms, money }: { rooms: readonly PgRoomCard[]; money: readonly Fact[] }) {
  const c = useColors();
  if (rooms.length === 0 && money.length === 0) return null;
  return (
    <Section title={rooms.length > 0 ? 'Rooms and beds' : 'What else you pay'}>
      {rooms.map((room) => {
        const notes = [room.details, room.deposit && `Deposit ${room.deposit}`].filter(Boolean);
        return (
          <View key={room.key} style={[styles.room, { borderColor: c.line }]} accessible>
            <View style={styles.roomWords}>
              <Text style={[textStyles.rowTitle, { color: c.ink }]}>{room.title}</Text>
              {notes.map((note) => (
                <Text key={note} style={[textStyles.note, { color: c.muted }]}>
                  {note}
                </Text>
              ))}
            </View>
            <View style={styles.rent}>
              <Text style={[textStyles.price, { color: c.ink }]}>{room.rent}</Text>
              <Text style={[textStyles.note, { color: c.muted }]}>a bed, a month</Text>
            </View>
            {room.bedsFree ? (
              <Badge label={room.bedsFree} tone={room.bedsFree === 'No beds free' ? 'neutral' : 'good'} />
            ) : null}
          </View>
        );
      })}
      <FactRows facts={money} />
    </Section>
  );
}

/** Rules that are a yes or a no, one to a line; a no is red, and its words say so too. */
export function RuleMarks({ marks }: { marks: readonly RuleMark[] }) {
  const c = useColors();
  return (
    <View style={styles.marks}>
      {marks.map(({ icon, label, isAllowed }) => (
        <View key={label} style={styles.mark}>
          <Icon name={icon} size={20} color={isAllowed ? c.ink : c.danger} />
          <Text style={[textStyles.body, styles.words, { color: c.ink }]}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  room: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: 1 },
  words: { flex: 1 },
  // Wide enough to push the rent under it, not to be squashed, when the text is large.
  roomWords: { flexGrow: 1, flexShrink: 1, flexBasis: 100 },
  rent: { alignItems: 'flex-end' },
  marks: { gap: 16, paddingVertical: 6 },
  mark: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
