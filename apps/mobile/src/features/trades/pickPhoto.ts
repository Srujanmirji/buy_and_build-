import * as ImagePicker from 'expo-image-picker';
import type { PickedDocument } from '@/features/estate/post/documents';
import { exportedImage } from '@/features/estate/post/pickedImage';

/** One photo from the library, or null when the person backed out. Rejects when the phone cannot hand it over. */
export async function pickPhoto(): Promise<PickedDocument | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    // iPhone photos are HEIC, which the API does not take: ask iOS for a JPEG instead.
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    quality: 0.8,
    exif: false,
  });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  return { ...exportedImage(asset, process.env.EXPO_OS), name: asset.fileName ?? '' };
}
