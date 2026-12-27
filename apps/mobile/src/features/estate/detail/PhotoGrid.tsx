import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Chip } from '@/features/ui/Chip';
import { Photo } from '@/features/ui/Photo';
import { PhotoLabel } from '@/features/ui/PhotoLabel';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { LabelledPhoto } from '../listingDisplay';
import { photoRooms, photosOf } from './photoRooms';

/** One wide and five in pairs, then a tile that opens the rest. */
const FIRST_SHOWN = 6;

/** Every photo of a home, one wide and then two to a row, with a pill for each room. `onOpen` gets the place among all of them. */
export function PhotoGrid({ photos, onOpen }: { photos: readonly LabelledPhoto[]; onOpen: (index: number) => void }) {
  const c = useColors();
  const [room, setRoom] = useState<string | null>(null);
  const [isAll, setAll] = useState(false);
  const rooms = photoRooms(photos);
  const inRoom = photosOf(photos, room);
  // One more than shown is a photo, not a tile that says "1 more".
  const isCut = !isAll && inRoom.length > FIRST_SHOWN + 1;
  const shown = isCut ? inRoom.slice(0, FIRST_SHOWN) : inRoom;
  return (
    <View style={styles.page}>
      {rooms.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rooms} contentContainerStyle={styles.pills}>
          {rooms.map(({ label, count }) => (
            <Chip
              key={label ?? 'all'}
              role="radio"
              label={`${label ?? 'All'} ${count}`}
              isSelected={label === room}
              onPress={() => setRoom(label)}
            />
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.grid}>
        {shown.map(({ uri, label, index }, place) => (
          <Pressable
            key={uri}
            onPress={() => onOpen(index)}
            accessibilityRole="imagebutton"
            accessibilityLabel={[label, `Photo ${index + 1} of ${photos.length}. Opens full screen`].filter(Boolean).join(', ')}
            style={({ pressed }) => [styles.tile, place === 0 ? styles.wide : styles.half, pressed && styles.pressed]}
          >
            <Photo source={uri} />
            {label ? (
              <View style={styles.label}>
                <PhotoLabel label={label} />
              </View>
            ) : null}
          </Pressable>
        ))}
        {isCut ? (
          <Pressable
            onPress={() => setAll(true)}
            accessibilityRole="button"
            accessibilityLabel={`Show ${inRoom.length - FIRST_SHOWN} more photos`}
            style={({ pressed }) => [styles.tile, styles.half, styles.more, { backgroundColor: c.tint }, pressed && styles.pressed]}
          >
            <Text style={[textStyles.heading, { color: c.ink }]}>{`${inRoom.length - FIRST_SHOWN} more`}</Text>
            <Text style={[textStyles.note, { color: c.ink }]}>{`See all ${inRoom.length} photos`}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: 14 },
  // The pills run off both sides of the screen.
  rooms: { marginHorizontal: -pageEdge },
  pills: { gap: 8, paddingHorizontal: pageEdge },
  // Stretched, a tile in a wrapping row that takes its height from its width comes out 0 high.
  grid: { alignItems: 'flex-start', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  tile: { borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  wide: { width: '100%', aspectRatio: 380 / 250 },
  half: { width: '48.7%', aspectRatio: 185 / 210 },
  label: { position: 'absolute', left: 8, right: 8, bottom: 8, alignItems: 'flex-start' },
  more: { alignItems: 'center', justifyContent: 'center', padding: 10 },
  pressed: { opacity: 0.8 },
});
