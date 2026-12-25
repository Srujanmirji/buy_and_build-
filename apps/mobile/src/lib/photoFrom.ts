import { PICK_FAILED } from '../features/estate/post/pickedImage.ts';

/** Where a photo comes from. */
export type PhotoFrom = 'camera' | 'library';

/** Only what of the library's options a camera takes: one still, compressed the same. */
export function cameraOptions<M>(library: { mediaTypes: M; quality: number; exif: boolean }) {
  return { mediaTypes: library.mediaTypes, quality: library.quality, exif: library.exif };
}

/**
 * Below Android 10 (API 29) the picker opens the camera only with
 * WRITE_EXTERNAL_STORAGE as well, which app.json blocks. `os` and `version` are
 * React Native's `Platform.OS` and `Platform.Version`.
 */
export const canTakePhoto = (os: string, version: number | string): boolean =>
  os !== 'android' || Number(version) >= 29;

export const CAMERA_REFUSED =
  'Camera access is off. Turn it on in Settings, or choose a photo from your phone.';

export const pickFailedWords = (from: PhotoFrom): string =>
  from === 'camera'
    ? 'Could not use the camera. Try again, or choose a photo from your phone.'
    : PICK_FAILED;
