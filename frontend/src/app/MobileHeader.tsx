import { useState } from 'react';
import { Link } from 'react-router';
import { placeLabel, useSelectedPlace } from '../lib/locationStore';
import { LocationPickerModal } from './LocationPickerModal';
import { BrandLogo } from './BrandLogo';
import { useSession } from '../lib/sessionStore';

function LocationIcon() {
  return (
    <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
      <path
        d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
      <circle cx="12" cy="10" r="2.2" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function AccountIcon() {
  return (
    <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
      <circle cx="12" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M5.5 20c.7-3.5 3-5.2 6.5-5.2s5.8 1.7 6.5 5.2"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.7"
      />
    </svg>
  );
}

export function MobileHeader() {
  const selectedCity = placeLabel(useSelectedPlace());
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const session = useSession();


  return (
    <header className="sticky top-0 z-40 flex h-14 w-full items-center justify-between border-b border-outline-variant bg-white/95 px-3 backdrop-blur-xl sm:h-16 sm:px-4 md:hidden">
      <BrandLogo compact />

      <div className="flex min-w-0 items-center gap-1 sm:gap-2">
        <button
          type="button"
          onClick={() => setIsLocationModalOpen(true)}
          aria-label={`Current location: ${selectedCity}. Click to change or access location.`}
          className="inline-flex min-h-[36px] min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-outline-variant bg-white px-2 text-[10px] font-bold text-on-surface hover:border-primary-container/50 sm:min-h-[38px] sm:px-2.5 sm:text-[11px]"
        >
          <span className="text-primary">
            <LocationIcon />
          </span>
          <span className="max-w-[88px] truncate sm:max-w-[120px]">{selectedCity}</span>
        </button>

        {/*
          Was hard-coded to /auth, so a signed-in user tapping their own
          account icon was sent to the OTP screen — while the bottom nav's
          Account tab took them to the right place. Same icon, two answers.
        */}
        <Link
          to={session ? '/account' : '/auth'}
          aria-label={session ? 'My account' : 'Sign in'}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container-low hover:text-primary sm:h-9 sm:w-9"
        >
          <AccountIcon />
        </Link>
      </div>

      <LocationPickerModal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
      />
    </header>
  );
}
