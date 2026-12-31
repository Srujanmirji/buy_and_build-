/** For a video. The picker rejects when the phone cannot hand it over: one only in iCloud while offline, or a conversion cut short. */
export const PICK_FAILED = 'Could not read that from your photo library. Check your connection and try again.';

/**
 * A picked photo as it will be sent.
 *
 * On Android expo-image-picker writes a compressed copy when `quality` is
 * below 1, as both pickers here ask, but still reports the original's type and
 * size: a HEIC photo, or one of 12 MB, was refused for what it used to be. The
 * copy is a PNG when its name ends in .png and a JPEG otherwise, whatever the
 * name says (File.toBitmapCompressFormat in the picker's source). Its size is
 * not reported; null means it is checked as it uploads.
 */
export function exportedImage(
  asset: { uri: string; mimeType?: string | null; fileSize?: number | null },
  os: string | undefined,
): { uri: string; mimeType: string; size: number | null } {
  if (os === 'android') {
    return { uri: asset.uri, mimeType: /\.png$/i.test(asset.uri) ? 'image/png' : 'image/jpeg', size: null };
  }
  return { uri: asset.uri, mimeType: asset.mimeType ?? 'image/jpeg', size: asset.fileSize ?? null };
}
