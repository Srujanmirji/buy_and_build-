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

/**
 * The picker hands over every photo or none: one it cannot read rejects the whole pick, and does
 * not say which. A damaged file does it, and so does one kept online while there is no connection.
 */
const PHOTOS_UNREAD =
  'A photo could not be read, so none were added. It may be damaged, or kept online and not on this phone. Choose again without it, or check your connection.';

export const pickFailedWords = (from: PhotoFrom): string =>
  from === 'camera'
    ? 'Could not use the camera. Try again, or choose a photo from your phone.'
    : PHOTOS_UNREAD;
