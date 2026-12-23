/** The public path a stored portfolio image is served from. */
export const portfolioImageUrl = (id: string, file: string) =>
  `/v1/services/portfolio/${id}/image/${file}`;

/** The storage key behind a portfolio item's image; null when it is a link elsewhere, or has none. */
export function portfolioImageKey(url: string, id: string): string | null {
  const prefix = portfolioImageUrl(id, '');
  if (!url.startsWith(prefix)) return null;
  const file = url.slice(prefix.length);
  return /^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(file) ? `professional_portfolio/${file}` : null;
}
