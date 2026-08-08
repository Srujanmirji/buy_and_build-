import { useEffect, useState } from 'react';
import { Card } from '@buybuild/ui/Card';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';

export function SellerPage() {
  const [kycStatus] = useState<'pending' | 'verified'>('verified');

  useEffect(() => {
    document.title = 'Seller & Provider Portal — Buy N Build';
  }, []);

  return (
    <div className="py-8 px-4 md:px-8 max-w-container-max mx-auto space-y-8">
      <header>
        <span className="text-xs font-bold text-secondary tracking-widest uppercase mb-1 inline-block">
          HUBBALLI–DHARWAD SELLER &amp; PROVIDER HUB
        </span>
        <h1 className="font-heading font-extrabold text-3xl text-on-surface">
          Seller &amp; Provider Dashboard
        </h1>
        <p className="text-on-surface-variant text-sm mt-1">
          Manage your materials depot, property listings, and local service lead requests.
        </p>
      </header>

      {/* KYC Verification Card */}
      <Card>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Badge variant={kycStatus === 'verified' ? 'primary' : 'secondary'}>
                {kycStatus === 'verified' ? 'KYC Business Verified' : 'KYC Pending'}
              </Badge>
              <span className="text-xs text-on-surface-variant">Hubballi Region</span>
            </div>
            <h2 className="font-heading font-bold text-lg text-on-surface">
              GSTIN &amp; Aadhaar Verification Status
            </h2>
          </div>

          <Button variant="outline" size="sm">
            View KYC Details
          </Button>
        </div>
      </Card>

      {/* Dashboard Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <span className="text-xs font-semibold text-on-surface-variant">Active Listings</span>
          <p className="text-3xl font-extrabold font-heading text-on-surface mt-1">12</p>
          <span className="text-xs text-primary-container font-semibold mt-2 inline-block">
            +2 added this week
          </span>
        </Card>

        <Card>
          <span className="text-xs font-semibold text-on-surface-variant">
            Buyer Contact Reveals
          </span>
          <p className="text-3xl font-extrabold font-heading text-secondary mt-1">48</p>
          <span className="text-xs text-on-surface-variant mt-2 inline-block">
            Verified leads unlocked by buyers
          </span>
        </Card>

        <Card>
          <span className="text-xs font-semibold text-on-surface-variant">Seller Subscription</span>
          <p className="text-lg font-bold font-heading text-on-surface mt-2">
            Verified Partner Plan
          </p>
          <span className="text-xs text-primary-container font-semibold mt-1 inline-block">
            Active until Dec 2026
          </span>
        </Card>
      </div>

      {/* Post New Listing Trigger */}
      <Card className="text-center py-8">
        <h3 className="font-heading font-bold text-lg text-on-surface mb-2">
          Want to list materials, property, or trade services?
        </h3>
        <p className="text-xs text-on-surface-variant max-w-md mx-auto mb-4">
          All listings undergo business verification before publishing to buyers in
          Hubballi–Dharwad.
        </p>
        <Button variant="primary">Create New Marketplace Listing</Button>
      </Card>
    </div>
  );
}
