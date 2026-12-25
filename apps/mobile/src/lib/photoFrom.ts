import { PICK_FAILED } from '../features/estate/post/pickedImage.ts';

/** Where a photo comes from. */
export type PhotoFrom = 'camera' | 'library';

/** Only what of the library's options a camera takes: one still, compressed the same. */
export function cameraOptions<M>(library: { mediaTypes: M; quality: number; exif: boolean }) {
  return { mediaTypes: library.mediaTypes, quality: library.quality, exif: library.exif };
}

export const CAMERA_REFUSED =
  'Camera access is off. Turn it on in Settings, or choose a photo from your phone.';

export const pickFailedWords = (from: PhotoFrom): string =>
  from === 'camera'
    ? 'Could not use the camera. Try again, or choose a photo from your phone.'
    : PICK_FAILED;
