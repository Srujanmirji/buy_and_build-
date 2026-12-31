/** For a video. The picker rejects when the phone cannot hand it over: a damaged one, one only in iCloud while offline, or a conversion cut short. */
export const PICK_FAILED = 'Could not read that video. It may be damaged. Choose another one, or check your connection and try again.';

/**
 * A photo from `launchPicker` as it will be sent: the compressed copy, never the original. On
 * iPhone the picker makes that copy and describes it. On Android the app makes it (launchCopies),
 * a PNG from a PNG and a JPEG from anything else, and its size is not known; null means it is
 * checked as it uploads.
 */
export function exportedImage(asset: { uri: string; mimeType?: string | null; fileSize?: number | null }): {
  uri: string;
  mimeType: string;
  size: number | null;
} {
  return { uri: asset.uri, mimeType: asset.mimeType ?? 'image/jpeg', size: asset.fileSize ?? null };
}
