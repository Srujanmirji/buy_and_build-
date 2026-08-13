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

const DEFAULT_ADS: AdBanner[] = [
  {
    id: 'ad-101',
    title: 'Genuine Construction & Interior Materials Delivered in 60 Minutes.',
    subtitle:
      'Order UltraTech Cement, CenturyPly, Polycab Wires, Asian Paints, and Sinks directly to your site in Bangalore with QR-verified authenticity certificates.',
    badgeText: '⚡ INSTANT SITE DELIVERY • 100% GENUINE MANUFACTURER CERTIFIED',
    ctaText: 'Get Wholesale Quote',
    ctaLink: '#quote',
    bgType: 'video',
    bgValue: '/Architectural_construction_time.mp4',
    placement: 'materials_hero',
    isActive: true,
    impressions: 14200,
    clicks: 1840,
    advertiserName: 'Buy N Build Direct Factory',
    createdAt: '2026-08-01',
  },
  {
    id: 'ad-102',
    title: 'UltraTech Super Cement Factory Direct Clearance Deal',
    subtitle:
      'Direct mill dispatch OPC 53 Grade bags delivered to site in under 60 minutes with QR code quality verification.',
    badgeText: '🏭 DIRECT MILL DISPATCH • UP TO 15% OFF BULK ORDERS',
    ctaText: 'Explore Cement Deals',
    ctaLink: '#cement',
    bgType: 'image',
    bgValue: '/hero_house_bg.jpg',
    placement: 'materials_hero',
    isActive: true,
    impressions: 8900,
    clicks: 920,
    advertiserName: 'UltraTech Cement India',
    createdAt: '2026-08-03',
  },
  {
    id: 'ad-103',
    title: 'CenturyPly & Action TESA HDHMR Interior Materials',
    subtitle:
      'Boiling Water Proof BWP sheets and moisture resistant boards delivered same-day to contractors across Bangalore.',
    badgeText: '🪵 100% BWP CERTIFIED • VIROKILL TECH INTEGRATED',
    ctaText: 'View Plywood Catalog',
    ctaLink: '#plywood',
    bgType: 'gradient',
    bgValue: 'from-brand-ink via-emerald-900 to-slate-950',
    placement: 'materials_hero',
    isActive: false,
    impressions: 4300,
    clicks: 410,
    advertiserName: 'CenturyPly Official Hub',
    createdAt: '2026-08-05',
  },
];

const STORAGE_KEY = 'buybuild_admin_ads';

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
