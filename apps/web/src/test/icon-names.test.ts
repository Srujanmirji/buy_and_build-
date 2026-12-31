import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const ICON_ONLY = {
  'properties/components/ListingGallery': ['Previous photo', 'Next photo'],
  'properties/components/DetailExtras': ['Previous listings', 'More listings'],
  'properties/components/PropertyHeroCarousel': ['Previous property category', 'Next property category'],
  'materials/components/MaterialsStorefront': ['Previous offer', 'Next offer'],
  'materials/routes/MaterialsPage': ['Remove', 'Clear search', 'Close filters', 'Close cart', 'Fewer', 'More'],
  'materials/routes/MaterialProductDetailPage': ['Decrease quantity', 'Increase quantity'],
  'seller/components/steps/DeliveryAreasStep': ['Remove'],
  'seller/routes/SellerPage': ['Dismiss notice'],
  'account/components/DeleteAccount': ['Close'],
  'services/components/ReferenceServices': ['Close dialog'],
  'services/components/DirectoryFilters': ['Close filters'],
  'services/routes/ListYourBusinessPage': ['Remove'],
  'properties/components/PropertyHeader': [
    'Search properties',
    'Login / Register',
    'Open property navigation',
    'Close property navigation',
  ],
};

it('shows each icon-only button’s name in the header’s style of tip', () => {
  for (const [file, names] of Object.entries(ICON_ONLY)) {
    const source = readFileSync(`src/features/${file}.tsx`, 'utf8');
    expect(source).toContain('ICON_TIP}');
    for (const name of names) expect(source).toContain(`data-tip="${name}"`);
  }
});
