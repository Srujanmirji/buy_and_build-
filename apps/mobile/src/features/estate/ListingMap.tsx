import { Linking, StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { TextLink } from '@/features/ui/TextLink';
import { radius } from '@/lib/theme';
import { useScheme } from '@/lib/useColors';

/** About two streets across: close enough to read the neighbourhood around the pin. */
const SPAN_DEGREES = 0.006;

/**
 * The poster's pin on a small map. The pin is public by the owner's decision;
 * the written address is not. The map is a picture, not a place to pan: it
 * sits inside a scrolling page, where a draggable map steals the scroll. A
 * tap, or the link, opens it in the phone's maps app for directions.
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
  const scheme = useScheme();
  const open = () => void Linking.openURL(mapsUrl);

  return (
    <View>
      {/* ponytail: no map on Android until there is a Google Maps API key; MapView crashes without one. */}
      {process.env.EXPO_OS === 'android' ? null : (
        <MapView
          style={styles.map}
          userInterfaceStyle={scheme}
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
      <TextLink label="Open in Maps" onPress={open} role="link" />
    </View>
  );
}

const styles = StyleSheet.create({
  map: { width: '100%', height: 180, borderRadius: radius.card },
});
