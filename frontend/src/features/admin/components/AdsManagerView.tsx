import { useState } from 'react';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import { Modal } from '@buybuild/ui/Modal';
import { useAdsStore, type AdBanner } from '../../../lib/adsStore';

export function AdsManagerView() {
  const { ads, addAd, toggleAdActive, deleteAd } = useAdsStore();
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  // Form State
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [badgeText, setBadgeText] = useState('');
  const [ctaText, setCtaText] = useState('Get Quote');
  const [ctaLink, setCtaLink] = useState('#quote');
  const [bgType, setBgType] = useState<AdBanner['bgType']>('video');
  const [bgValue, setBgValue] = useState('/Architectural_construction_time.mp4');
  const [placement, setPlacement] = useState<AdBanner['placement']>('materials_hero');
  const [advertiserName, setAdvertiserName] = useState('');

  const activeAdsCount = ads.filter((a) => a.isActive).length;
  const totalImpressions = ads.reduce((sum, a) => sum + a.impressions, 0);
  const totalClicks = ads.reduce((sum, a) => sum + a.clicks, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !subtitle) return;

    addAd({
      title,
      subtitle,
      badgeText: badgeText || '⚡ INSTANT DISPATCH • AUTHENTIC CERTIFIED',
      ctaText: ctaText || 'Learn More',
      ctaLink: ctaLink || '#',
      bgType,
      bgValue: bgValue || '/hero_house_bg.jpg',
      placement,
      isActive: true,
      advertiserName: advertiserName || 'Buy N Build Ads Network',
    });

    // Reset Form
    setTitle('');
    setSubtitle('');
    setBadgeText('');
    setAdvertiserName('');
    setIsCreateModalOpen(false);
  };

  return (
    <div className="space-y-6" data-testid="ads-manager-view">
      {/* Top Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-2xl">📢</span>
            <h2 className="font-heading font-black text-xl text-brand-ink">
              Ad Campaigns &amp; Hero Background Manager
            </h2>
          </div>
          <p className="text-xs text-slate-500 font-semibold mt-1">
            Manage running advertisements, video/image background hero banners, and active campaign
            placements across the marketplace.
          </p>
        </div>

        <Button
          variant="primary"
          className="bg-brand-ink hover:bg-slate-950 text-white font-extrabold text-xs py-3 px-5 rounded-2xl cursor-pointer"
          onClick={() => setIsCreateModalOpen(true)}
        >
          ➕ Create New Ad Campaign
        </Button>
      </div>

      {/* Campaign Performance Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-1">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
            Total Campaigns
          </span>
          <span className="text-2xl font-black text-slate-900 block font-heading">
            {ads.length}
          </span>
          <span className="text-[11px] font-bold text-emerald-600 block">System Active</span>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-1">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
            Running Background Ads
          </span>
          <span className="text-2xl font-black text-emerald-700 block font-heading">
            {activeAdsCount}
          </span>
          <span className="text-[11px] font-bold text-slate-500 block">Live on Marketplace</span>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-1">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
            Total Impressions
          </span>
          <span className="text-2xl font-black text-slate-900 block font-heading">
            {totalImpressions.toLocaleString()}
          </span>
          <span className="text-[11px] font-bold text-slate-500 block">Hero Views</span>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-1">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
            Total Clicks
          </span>
          <span className="text-2xl font-black text-amber-600 block font-heading">
            {totalClicks.toLocaleString()}
          </span>
          <span className="text-[11px] font-bold text-emerald-600 block">
            {totalImpressions > 0 ? ((totalClicks / totalImpressions) * 100).toFixed(1) : 0}% CTR
          </span>
        </div>
      </div>

      {/* Ads List Grid */}
      <div className="space-y-4">
        <h3 className="font-heading font-black text-lg text-slate-900">
          Running Ad Campaigns ({ads.length})
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {ads.map((ad) => (
            <div
              key={ad.id}
              className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden flex flex-col justify-between"
            >
              {/* Background Media Preview Box */}
              <div className="relative h-44 w-full bg-slate-900 flex items-center justify-center overflow-hidden p-6 text-white text-center">
                {ad.bgType === 'video' ? (
                  <video
                    src={ad.bgValue}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="absolute inset-0 w-full h-full object-cover opacity-50"
                  />
                ) : ad.bgType === 'image' ? (
                  <img
                    src={ad.bgValue}
                    alt={ad.title}
                    className="absolute inset-0 w-full h-full object-cover opacity-40"
                  />
                ) : (
                  <div className={`absolute inset-0 bg-gradient-to-r ${ad.bgValue} opacity-90`} />
                )}

                <div className="relative z-10 space-y-1.5 max-w-md">
                  <span className="bg-white/20 backdrop-blur-sm text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full inline-block border border-white/20">
                    {ad.badgeText}
                  </span>
                  <h4 className="font-heading font-black text-base text-white line-clamp-1 leading-snug">
                    {ad.title}
                  </h4>
                  <p className="text-xs text-slate-200 line-clamp-1 font-medium">{ad.subtitle}</p>
                </div>

                <div className="absolute top-3 right-3 z-20">
                  <Badge variant={ad.isActive ? 'primary' : 'neutral'}>
                    {ad.isActive ? '🟢 RUNNING' : '⏸️ PAUSED'}
                  </Badge>
                </div>
              </div>

              {/* Campaign Stats & Actions Footer */}
              <div className="p-5 space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-500 font-semibold border-b border-slate-100 pb-3">
                  <div>
                    <span className="text-slate-400 block text-[10px] font-black uppercase">
                      Advertiser
                    </span>
                    <span className="text-slate-900 font-bold">{ad.advertiserName}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] font-black uppercase">
                      Placement
                    </span>
                    <span className="text-brand-ink font-bold">{ad.placement}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] font-black uppercase">
                      Clicks
                    </span>
                    <span className="text-amber-600 font-extrabold">{ad.clicks}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => toggleAdActive(ad.id)}
                    className={`flex-1 py-2.5 rounded-xl font-black text-xs transition-colors cursor-pointer border ${
                      ad.isActive
                        ? 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
                        : 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                    }`}
                  >
                    {ad.isActive ? 'Pause Campaign' : 'Activate Campaign'}
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteAd(ad.id)}
                    className="px-4 py-2.5 bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs rounded-xl border border-red-200 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Create Ad Campaign Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Create New Background Ad Campaign"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Campaign Title / Headline *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. UltraTech Super Cement Factory Direct Deal"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-semibold text-slate-900 focus:outline-none focus:bg-white focus:border-brand-ink"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Ad Subtitle / Body Description *
            </label>
            <textarea
              required
              rows={2}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="e.g. Direct mill dispatch OPC 53 Grade bags delivered in 60 minutes with QR code verification."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-semibold text-slate-900 focus:outline-none focus:bg-white focus:border-brand-ink"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Badge Ribbon Text
              </label>
              <input
                type="text"
                value={badgeText}
                onChange={(e) => setBadgeText(e.target.value)}
                placeholder="e.g. ⚡ 60-MIN EXPRESS DISPATCH"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs font-semibold text-slate-900 focus:outline-none focus:bg-white focus:border-brand-ink"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Advertiser Name</label>
              <input
                type="text"
                value={advertiserName}
                onChange={(e) => setAdvertiserName(e.target.value)}
                placeholder="e.g. UltraTech Cement Ltd"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs font-semibold text-slate-900 focus:outline-none focus:bg-white focus:border-brand-ink"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                CTA Button Text &amp; Link
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={ctaText}
                  onChange={(e) => setCtaText(e.target.value)}
                  placeholder="e.g. Get Quote"
                  className="w-1/2 bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs font-semibold text-slate-900 focus:outline-none focus:bg-white focus:border-brand-ink"
                />
                <input
                  type="text"
                  value={ctaLink}
                  onChange={(e) => setCtaLink(e.target.value)}
                  placeholder="#link"
                  className="w-1/2 bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs font-semibold text-slate-900 focus:outline-none focus:bg-white focus:border-brand-ink"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Target Placement
              </label>
              <select
                value={placement}
                onChange={(e) => setPlacement(e.target.value as AdBanner['placement'])}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs font-bold text-slate-900 focus:outline-none focus:bg-white focus:border-brand-ink"
              >
                <option value="materials_hero">Materials Page Hero Section</option>
                <option value="home_banner">Homepage Main Banner</option>
                <option value="sidebar">Sidebar Promo</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Background Type</label>
              <select
                value={bgType}
                onChange={(e) => setBgType(e.target.value as AdBanner['bgType'])}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs font-bold text-slate-900 focus:outline-none focus:bg-white focus:border-brand-ink"
              >
                <option value="video">Video Background (MP4)</option>
                <option value="image">Image Background (JPG/PNG)</option>
                <option value="gradient">Tailwind CSS Gradient</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Background Media URL / Gradient Value
              </label>
              <input
                type="text"
                value={bgValue}
                onChange={(e) => setBgValue(e.target.value)}
                placeholder="e.g. /Architectural_construction_time.mp4 or /hero_house_bg.jpg"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs font-semibold text-slate-900 focus:outline-none focus:bg-white focus:border-brand-ink"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(false)}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl"
            >
              Cancel
            </button>

            <button
              type="submit"
              className="px-5 py-2.5 bg-brand-ink hover:bg-slate-950 text-white font-extrabold text-xs rounded-xl shadow-sm border-none cursor-pointer"
            >
              Publish &amp; Launch Campaign
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
