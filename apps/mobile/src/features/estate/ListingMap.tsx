import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

/** About two streets across: close enough to read the neighbourhood around the pin. */
const SPAN_DEGREES = 0.006;

/**
 * The poster's pin on a small map. The pin is public by the owner's decision;
 * the written address is not. The map is a picture, not a place to pan: it
 * sits inside a scrolling page, where a draggable map steals the scroll. A
 * tap, or the button, opens it in the phone's maps app for directions.
 */
export function ListingMap({
  latitude,
  longitude,
  title,
  mapsUrl,
}: {
  latitude: number;
  longitude: number;
  title: string;
  mapsUrl: string;
}) {
  const open = () => void Linking.openURL(mapsUrl);

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Location</Text>
      <MapView
        style={styles.map}
        initialRegion={{ latitude, longitude, latitudeDelta: SPAN_DEGREES, longitudeDelta: SPAN_DEGREES }}
        scrollEnabled={false}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        liteMode
        onPress={open}
        accessibilityLabel={`Map showing where ${title} is`}
      >
        <Marker coordinate={{ latitude, longitude }} />
      </MapView>
      <Pressable
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        onPress={open}
        accessibilityRole="link"
      >
        <Text style={styles.buttonText}>Open in Maps</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderColor: '#e2e8f0',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 10,
    marginTop: 14,
  },
  cardTitle: { fontSize: 11, fontWeight: '800', color: '#64748b', textTransform: 'uppercase' },
  map: { width: '100%', height: 180, borderRadius: 10 },
  button: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  pressed: { opacity: 0.7 },
  buttonText: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
});
