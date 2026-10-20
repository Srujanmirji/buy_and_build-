/**
 * schema.org breadcrumbs, as a React Router meta descriptor.
 *
 * The one piece of structured data search engines actually show for pages
 * like these: the trail under the result ("Buy N Build › Properties ›
 * Hubballi") instead of a bare URL. React Router writes it as
 * `application/ld+json`, escaping `<`, `>` and `&` inside it, so a listing
 * title cannot close the tag — and as a data block it is never executed, so
 * the page's script policy does not apply to it.
 */
export interface Crumb {
  name: string;
  /** Absolute. A crawler reading the markup has no page to resolve against. */
  url: string;
}

export function breadcrumbs(crumbs: Crumb[]) {
  return {
    'script:ld+json': {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map((crumb, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: crumb.name,
        item: crumb.url,
      })),
    },
  };
}
