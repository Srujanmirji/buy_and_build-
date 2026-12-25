import { imageUri } from '../../lib/images.ts';

/**
 * A product's photos as the app may show them: the main one, then the gallery's.
 * Cement has none here: it is always the plain bag, never a company's picture.
 */
export function productPhotos(
  product: { category: string; imageUrl?: string | null; images?: readonly string[] },
  assetBaseUrl: string,
): string[] {
  if (product.category === 'cement') return [];
  const all = [product.imageUrl, ...(product.images ?? [])].map((path) =>
    imageUri(path, assetBaseUrl),
  );
  return [...new Set(all.filter((uri): uri is string => uri !== null))];
}
