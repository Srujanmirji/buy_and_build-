import { useEffect, useState } from 'react';

export interface AdBanner {
  id: string;
  title: string;
  subtitle: string;
  badgeText: string;
  ctaText: string;
  ctaLink: string;
  bgType: 'gradient' | 'image' | 'video';
  bgValue: string; // URL or CSS gradient
  placement: 'materials_hero' | 'home_banner' | 'sidebar';
  isActive: boolean;
  impressions: number;
  clicks: number;
  advertiserName: string;
  createdAt: string;
}

/**
 * The one banner the materials page starts with: our own, honest about what
 * the marketplace is. The old defaults promised "60 minutes" delivery "in
 * Bangalore", QR-verified authenticity and an UltraTech clearance deal, with
 * invented impression counts — none of it true.
 */
const DEFAULT_ADS: AdBanner[] = [
  {
    id: 'ad-house-materials',
    title: 'Building materials from sellers near you',
    subtitle:
      'Cement, steel, plywood, wiring and fittings, priced by local sellers and delivered to your site.',
    badgeText: 'Buy N Build',
    ctaText: 'Become a seller',
    ctaLink: '/seller',
    bgType: 'image',
    bgValue: '/hero_house_bg.jpg',
    placement: 'materials_hero',
    isActive: true,
    impressions: 0,
    clicks: 0,
    advertiserName: 'Buy N Build',
    createdAt: '2026-10-16',
  },
];

// v2: the v1 defaults were fabricated; a new key drops the cached copies.
const STORAGE_KEY = 'buybuild_admin_ads_v2';

export function getStoredAds(): AdBanner[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_ADS));
      return DEFAULT_ADS;
    }
    return JSON.parse(raw);
  } catch {
    return DEFAULT_ADS;
  }
}

export function saveAds(ads: AdBanner[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ads));
    window.dispatchEvent(new Event('buybuild_ads_updated'));
  } catch {
    // Save error fallback
  }
}

export function addAd(
  newAd: Omit<AdBanner, 'id' | 'impressions' | 'clicks' | 'createdAt'>,
): AdBanner {
  const current = getStoredAds();
  const created: AdBanner = {
    ...newAd,
    id: `ad-${Date.now()}`,
    impressions: 0,
    clicks: 0,
    createdAt: new Date().toISOString().split('T')[0],
  };
  const updated = [created, ...current];
  saveAds(updated);
  return created;
}

export function toggleAdActive(id: string) {
  const current = getStoredAds();
  const updated = current.map((ad) => (ad.id === id ? { ...ad, isActive: !ad.isActive } : ad));
  saveAds(updated);
}

export function deleteAd(id: string) {
  const current = getStoredAds();
  const updated = current.filter((ad) => ad.id !== id);
  saveAds(updated);
}

export function incrementAdClick(id: string) {
  const current = getStoredAds();
  const updated = current.map((ad) => (ad.id === id ? { ...ad, clicks: ad.clicks + 1 } : ad));
  saveAds(updated);
}

// React Custom Hook for listening to live ad updates
export function useAdsStore() {
  const [ads, setAds] = useState<AdBanner[]>(getStoredAds());

  useEffect(() => {
    const handleUpdate = () => {
      setAds(getStoredAds());
    };
    window.addEventListener('buybuild_ads_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener('buybuild_ads_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  return {
    ads,
    activeMaterialsHeroAds: ads.filter((a) => a.placement === 'materials_hero' && a.isActive),
    addAd: (newAd: Omit<AdBanner, 'id' | 'impressions' | 'clicks' | 'createdAt'>) => addAd(newAd),
    toggleAdActive: (id: string) => toggleAdActive(id),
    deleteAd: (id: string) => deleteAd(id),
    incrementClick: (id: string) => incrementAdClick(id),
  };
}
