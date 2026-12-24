import { router } from 'expo-router';

interface MaterialSearch {
  category?: string;
  /** Opens the keyboard: from the search pill, not from a category. */
  isTyping?: boolean;
}

/** Opens Material search inside the tab it was asked from, so Back returns there. */
export function openMaterialSearch(tab: 'shop' | 'categories', { category = '', isTyping = false }: MaterialSearch = {}): void {
  router.push({
    pathname: `/(materials)/(${tab})/material-search`,
    params: { q: '', category, ...(isTyping ? { typing: '1' } : {}) },
  });
}
