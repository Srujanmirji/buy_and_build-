import { useEffect } from 'react';
import { Card } from '@buybuild/ui/Card';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import { useNavigate } from 'react-router';
import { ProfileForm } from './components/ProfileForm';
import { OrderHistory } from './components/OrderHistory';
import { signOut } from '../../lib/sessionStore';

export function AccountPage() {
  const navigate = useNavigate();

  useEffect(() => {
    document.title = 'My Account — Buy N Build';
  }, []);

  const revealLedger = [
    {
      id: 'rev-1',
      type: 'Property Contact',
      name: 'Prime Commercial Office Space',
      contact: '+91 98450 12345',
      date: '2026-08-04',
    },
    {
      id: 'rev-2',
      type: 'Service Contact',
      name: 'Karnataka Civil Contractors',
      contact: '+91 98860 33445',
      date: '2026-08-03',
    },
  ];

  return (
    <div className="py-8 px-4 md:px-8 max-w-container-max mx-auto space-y-8">
      <header>
        <span className="text-xs font-bold text-primary-container tracking-widest uppercase mb-1 inline-block">
          BUYER ACCOUNT &amp; SUBSCRIPTIONS
        </span>
        <h1 className="font-heading font-extrabold text-3xl text-on-surface">My Account</h1>
      </header>

      <ProfileForm />

      <OrderHistory />

      {/* Plan Status Card */}
      <Card>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Badge variant="secondary">Free Buyer Plan</Badge>
              <span className="text-xs text-on-surface-variant">5 Contact Reveals / Month</span>
            </div>
            <h2 className="font-heading font-bold text-xl text-on-surface">
              3 Reveals Remaining This Month
            </h2>
          </div>
          <Button variant="secondary">Upgrade to Premium (₹499/mo)</Button>
        </div>
      </Card>

      {/* Contact Reveal History Ledger */}
      <div>
        <h2 className="font-heading font-bold text-xl text-on-surface mb-4">
          Recent Contact Reveals
        </h2>

        <div className="space-y-3">
          {revealLedger.map((item) => (
            <Card key={item.id} className="flex items-center justify-between">
              <div>
                <Badge variant="neutral" className="mb-1">
                  {item.type}
                </Badge>
                <h3 className="font-heading font-bold text-sm text-on-surface">{item.name}</h3>
                <p className="text-xs text-on-surface-variant">Revealed on {item.date}</p>
              </div>

              <div className="text-right">
                <span className="font-bold text-sm text-primary-container block">
                  {item.contact}
                </span>
              </div>
            </Card>
          ))}
        </div>
      </div>
      {/*
        A buyer previously had no way to sign out anywhere in the app — the
        only Sign Out was in the agent workspace, and it was a link that did
        not end the session.
      */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-heading font-black text-base text-on-surface">Sign out</h2>
            <p className="text-xs text-on-surface-variant font-semibold mt-0.5">
              Ends this session everywhere it is used. Worth doing on a shared device.
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => {
              void signOut().then(() => navigate('/'));
            }}
            className="text-rose-700 border-rose-200 hover:bg-rose-50"
          >
            Sign out
          </Button>
        </div>
      </Card>

    </div>
  );
}
