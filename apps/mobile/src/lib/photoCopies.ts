import type { ImagePickerAsset, ImagePickerOptions, ImagePickerResult } from 'expo-image-picker';

/** What the picker gave, and how many of the chosen photos had to be left out of it. */
export type PickedPhotos = ImagePickerResult & { leftOut: number };

export type Launch = (options: ImagePickerOptions) => Promise<ImagePickerResult>;
export type LaunchOptions = ImagePickerOptions & { quality: number };

/** The parts of expo-image-manipulator used here. Only preparePhotos.android.ts may import the package. */
interface Rendered {
  saveAsync(options: {
    format: 'png' | 'jpeg';
    compress: number;
  }): Promise<{ uri: string; width: number; height: number }>;
  release(): void;
}
export interface Opened {
  renderAsync(): Promise<Rendered>;
  release(): void;
}
type Open = (uri: string) => Opened;
type Discard = (uri: string) => void;

/**
 * Below quality 1 the picker decodes the photos itself, and one it cannot decode loses the whole
 * pick. At 1 it hands over the originals unread, and each is compressed here on its own.
 * What it hands over is the app's own duplicate, full size and with its location in it, so each is
 * deleted once it has been dealt with. The person's photo is not touched.
 */
export async function launchCopies(
  launch: Launch,
  options: LaunchOptions,
  open: Open,
  discard: Discard,
): Promise<PickedPhotos> {
  const result = await launch({ ...options, quality: 1 });
  if (result.canceled) return { ...result, leftOut: 0 };
  const assets: ImagePickerAsset[] = [];
  // One after another: opening a photo decodes it, and a large one takes some 200 MB until it is released.
  for (const asset of result.assets) {
    try {
      assets.push(await copyOf(asset, options.quality, open));
    } catch {
      // Left out, and counted below.
    }
    try {
      discard(asset.uri);
    } catch {
      // It only takes up room until Android clears the cache; the copy is still good.
    }
  }
  return { ...result, assets, leftOut: result.assets.length - assets.length };
}

/** The asset as its copy is. The pixels are already turned upright, and nothing of the original's EXIF, location included, is in it. */
async function copyOf(
  asset: ImagePickerAsset,
  quality: number,
  open: Open,
): Promise<ImagePickerAsset> {
  const format = /png$/i.test(asset.mimeType ?? '') ? 'png' : 'jpeg';
  const context = open(asset.uri);
  try {
    const image = await context.renderAsync();
    try {
      const { uri, width, height } = await image.saveAsync({ format, compress: quality });
      // The copy's size is not reported, and the original's would be wrong.
      return { ...asset, uri, width, height, mimeType: `image/${format}`, fileSize: undefined };
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

/** The one photo chosen was handed over, but could not be read. */
export class PhotoUnreadError extends Error {}

/** Where only one can be chosen: that photo, or null when the person backed out. */
export function onlyPhoto(result: PickedPhotos): ImagePickerAsset | null {
  if (result.leftOut > 0) throw new PhotoUnreadError();
  return result.assets?.[0] ?? null;
}
