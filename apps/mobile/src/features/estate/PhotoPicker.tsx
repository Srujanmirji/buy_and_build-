import { useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius } from '@/lib/theme';
import { MAX_PHOTOS, photoProblem, withPicked, type PickedPhoto } from './listingPhotos';

/**
 * Photos for a new listing, chosen from the library and uploaded once the
 * listing exists. The first one is the cover, as on the website.
 */
export function PhotoPicker({
  photos,
  onChange,
  disabled,
}: {
  photos: PickedPhoto[];
  onChange: (photos: PickedPhoto[]) => void;
  disabled: boolean;
}) {
  const [note, setNote] = useState('');

  const pick = async () => {
    setNote('');
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: MAX_PHOTOS - photos.length,
      // iPhone photos are HEIC, which the API does not take: ask iOS for a JPEG instead.
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      quality: 0.8,
      exif: false,
    });
    if (result.canceled) return;

    const picked = result.assets.map((asset) => ({
      uri: asset.uri,
      mimeType: asset.mimeType ?? 'image/jpeg',
      fileSize: asset.fileSize ?? null,
    }));
    const usable = picked.filter((photo) => photoProblem(photo) === null);
    const firstProblem = picked.map(photoProblem).find((problem) => problem !== null);
    if (firstProblem) setNote(firstProblem);
    onChange(withPicked(photos, usable));
  };

  return (
    <View style={styles.group}>
      <Text style={styles.label}>
        Photos <Text style={styles.optional}>(up to {MAX_PHOTOS}; the first is the cover)</Text>
      </Text>
      {photos.length > 0 ? (
        <View style={styles.grid}>
          {photos.map((photo, index) => (
            <View key={photo.uri} style={styles.tile}>
              <Image source={{ uri: photo.uri }} style={styles.thumb} accessibilityIgnoresInvertColors />
              {index === 0 ? <Text style={styles.cover}>Cover</Text> : null}
              <Pressable
                onPress={() => onChange(photos.filter((other) => other.uri !== photo.uri))}
                disabled={disabled}
                style={styles.remove}
                accessibilityRole="button"
                accessibilityLabel={`Remove photo ${index + 1}`}
              >
                <Text style={styles.removeText}>Remove</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.hint}>Listings with photos get far more enquiries.</Text>
      )}
      {photos.length < MAX_PHOTOS ? (
        <Pressable
          onPress={() => void pick()}
          disabled={disabled}
          style={({ pressed }) => [styles.add, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.addText}>{photos.length ? 'Add more photos' : 'Add photos'}</Text>
        </Pressable>
      ) : null}
      {note ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8, marginTop: 14 },
  label: { fontSize: 11, fontFamily: fonts.bold, color: colors.muted, textTransform: 'uppercase' },
  optional: { fontFamily: fonts.regular, textTransform: 'none' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '31%', gap: 4 },
  thumb: { width: '100%', aspectRatio: 1, borderRadius: radius.control, backgroundColor: colors.surfaceDim },
  cover: {
    position: 'absolute',
    top: 6,
    left: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.control,
    overflow: 'hidden',
    backgroundColor: colors.scrim,
    color: colors.white,
    fontSize: 11,
    fontFamily: fonts.bold,
  },
  remove: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  removeText: { fontSize: 13, fontFamily: fonts.semibold, color: colors.error },
  hint: { fontSize: 13, fontFamily: fonts.regular, color: colors.body },
  add: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.control,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.actionPale },
  addText: { fontSize: 14, fontFamily: fonts.semibold, color: colors.ink },
  error: { fontSize: 13, fontFamily: fonts.bold, color: colors.error },
});
