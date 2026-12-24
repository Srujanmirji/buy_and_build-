import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { colors, fonts, radius } from '@/lib/theme';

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
      {/* ponytail: no map on Android until there is a Google Maps API key; MapView crashes without one. */}
      {process.env.EXPO_OS === 'android' ? null : (
        <MapView
          style={styles.map}
          userInterfaceStyle="dark"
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
      )}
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
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
    gap: 10,
    marginTop: 14,
  },
  cardTitle: { fontSize: 16, fontFamily: fonts.headingBold, color: colors.ink },
  map: { width: '100%', height: 180, borderRadius: radius.control },
  button: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.control,
  },
  pressed: { opacity: 0.7 },
  buttonText: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
});
