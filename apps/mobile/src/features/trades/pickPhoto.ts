import * as ImagePicker from 'expo-image-picker';
import type { PickedDocument } from '@/features/estate/post/documents';
import { exportedImage } from '@/features/estate/post/pickedImage';
import { launchPicker } from '@/features/ui/PhotoSourceSheet';
import { onlyPhoto } from '@/lib/photoCopies';
import type { PhotoFrom } from '@/lib/photoFrom';

/** One photo from the camera or the library, or null when the person backed out. Rejects when the phone cannot hand it over or read it. */
export async function pickPhoto(from: PhotoFrom): Promise<PickedDocument | null> {
  const result = await launchPicker(from, {
    mediaTypes: ['images'],
    // iPhone photos are HEIC, which the API does not take: ask iOS for a JPEG instead.
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    // As the listing photos: keeps a detailed one under the 8 MB limit.
    quality: 0.5,
    exif: false,
  });
  const asset = onlyPhoto(result);
  if (!asset) return null;
  const file = exportedImage(asset);
  // Nothing says how big Android's copy is. Read it, so one too large is refused before a job is added for it.
  const size = file.size ?? (await (await fetch(file.uri)).blob()).size;
  return { ...file, size, name: asset.fileName ?? '' };
}
