import { useEffect, useState } from 'react';
import { Modal } from '@buybuild/ui/Modal';
import { Button } from '@buybuild/ui/Button';
import { Badge } from '@buybuild/ui/Badge';
import type { HomepageAdCampaign } from '../ads/types';

interface HomepageEntryAdModalProps {
  campaign?: HomepageAdCampaign;
}

export function HomepageEntryAdModal({ campaign }: HomepageEntryAdModalProps) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!campaign || !campaign.active) return;

    // Session-based frequency check
    const isDismissed = sessionStorage.getItem('bnb_entry_ad_dismissed');
    if (isDismissed === 'true') return;

    // 2 second delay after page load
    const timer = setTimeout(() => {
      setIsOpen(true);
    }, 2000);

    return () => clearTimeout(timer);
  }, [campaign]);

  const handleClose = () => {
    sessionStorage.setItem('bnb_entry_ad_dismissed', 'true');
    setIsOpen(false);
  };

  if (!campaign || !campaign.active || !isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={`Advertisement — ${campaign.advertiserName}`}
    >
      <div className="space-y-5 text-slate-800 text-left" data-testid="homepage-entry-ad-modal">
        <div className="flex items-center justify-between">
          <Badge variant="secondary" shape="pill" className="text-[10px] uppercase font-bold">
            {campaign.disclosureLabel}
          </Badge>
          <span className="text-xs font-bold text-slate-500">{campaign.advertiserName}</span>
        </div>

        {campaign.image && (
          <div className="h-52 w-full rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/80 relative">
            <img
              src={campaign.image}
              alt={campaign.headline}
              className="w-full h-full object-cover"
              width={640}
              height={208}
            />
          </div>
        )}

        <div className="space-y-2">
          <h3 className="font-heading font-black text-xl text-slate-900 leading-snug">
            {campaign.headline}
          </h3>
          {campaign.supportingText && (
            <p className="text-xs md:text-sm text-slate-600 font-medium leading-relaxed">
              {campaign.supportingText}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
          <span className="text-[11px] text-slate-400 font-medium">
            Don't show again this session
          </span>
          <a
            href={campaign.destination}
            className="no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary-container"
          >
            <Button variant="primary" size="sm" className="text-xs font-bold px-5 py-2.5">
              {campaign.ctaLabel || 'Explore Offer'} →
            </Button>
          </a>
        </div>
      </div>
    </Modal>
  );
}
