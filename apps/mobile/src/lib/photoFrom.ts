import { PhotoUnreadError } from './photoCopies.ts';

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
 * What the picker says when it fails as a whole: a photo it could not hand over, and it does not
 * say which. One kept online while there is no connection does it, and on iPhone a damaged one too.
 */
const PHOTOS_UNREAD =
  'A photo could not be read, so none were added. It may be damaged, or kept online and not on this phone. Choose again without it, or check your connection.';

export const pickFailedWords = (from: PhotoFrom): string =>
  from === 'camera'
    ? 'Could not use the camera. Try again, or choose a photo from your phone.'
    : PHOTOS_UNREAD;

/** Where only one photo can be chosen: why the pick, or that photo, failed. */
export function photoFailedWords(from: PhotoFrom, cause: unknown): string {
  if (cause instanceof PhotoUnreadError) {
    return from === 'camera'
      ? 'The photo you took could not be read. Take it again, or choose one from your phone.'
      : 'That photo could not be read. It may be damaged, or a kind of file this phone cannot open. Choose another one.';
  }
  return from === 'camera'
    ? pickFailedWords(from)
    : 'That photo could not be read. It may be damaged, or kept online and not on this phone. Choose another one, or check your connection.';
}

/** Several were chosen and some, or all, could not be read. '' when none were left out. */
export function leftOutWords(from: PhotoFrom, leftOut: number, added: number): string {
  if (leftOut === 0) return '';
  if (added === 0) {
    return leftOut === 1
      ? photoFailedWords(from, new PhotoUnreadError())
      : `None of the ${leftOut} photos could be read, so none were added. They may be damaged, or a kind of file this phone cannot open. Choose others.`;
  }
  const [which, they] =
    leftOut === 1
      ? ['1 photo could not be read and was', 'It']
      : [`${leftOut} photos could not be read and were`, 'They'];
  const others = added === 1 ? 'The other one was added.' : `The other ${added} were added.`;
  return `${which} left out. ${they} may be damaged, or a kind of file this phone cannot open. ${others}`;
}
