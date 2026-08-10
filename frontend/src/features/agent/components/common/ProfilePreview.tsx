import React, { useState } from 'react';
import type { AgentPublicProfileData } from '../../types';

interface ProfilePreviewProps {
  profile: AgentPublicProfileData;
}

export const ProfilePreview: React.FC<ProfilePreviewProps> = ({ profile }) => {
  const [deviceMode, setDeviceMode] = useState<'desktop' | 'mobile'>('desktop');

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="font-heading font-bold text-slate-900 text-sm flex items-center gap-2">
          <span>👁️</span> Public Profile Live Preview
        </h4>
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
          <button
            type="button"
            onClick={() => setDeviceMode('desktop')}
            className={`px-2.5 py-1 text-[10px] font-bold rounded cursor-pointer transition-colors ${
              deviceMode === 'desktop'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            🖥️ Desktop
          </button>
          <button
            type="button"
            onClick={() => setDeviceMode('mobile')}
            className={`px-2.5 py-1 text-[10px] font-bold rounded cursor-pointer transition-colors ${
              deviceMode === 'mobile'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            📱 Mobile (390px)
          </button>
        </div>
      </div>

      <div
        className={`mx-auto bg-white rounded-2xl border border-slate-200 shadow-md p-6 transition-all ${
          deviceMode === 'mobile' ? 'max-w-[390px]' : 'w-full'
        }`}
      >
        <div className="flex flex-col sm:flex-row items-start gap-5 pb-6 border-b border-slate-100">
          <div className="w-20 h-20 rounded-full bg-slate-200 border-2 border-amber-500 overflow-hidden shrink-0">
            {profile.photoUrl ? (
              <img
                src={profile.photoUrl}
                alt={profile.displayName}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-400 font-bold text-2xl">
                👤
              </div>
            )}
          </div>

          <div className="space-y-1.5 flex-grow">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-heading font-black text-slate-900 text-lg sm:text-xl">
                {profile.displayName || 'Your Public Name'}
              </h3>
              {profile.showPublicReraBadge && profile.publicReraNumber && (
                <span className="bg-emerald-100 text-emerald-900 text-[10px] font-black px-2 py-0.5 rounded-full border border-emerald-300">
                  ✓ RERA: {profile.publicReraNumber}
                </span>
              )}
            </div>

            <p className="text-xs font-bold text-amber-700 font-heading">
              {profile.headline || 'Real Estate Agent / Consultant'}
            </p>

            {profile.agencyName && (
              <p className="text-xs text-slate-500 font-medium">
                🏢 {profile.agencyName}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-600 font-medium">
              <span>⭐ {profile.experienceYears}+ Years Experience</span>
              <span>•</span>
              <span>🕒 {profile.businessHours || 'Mon - Sat: 09:00 AM - 07:00 PM'}</span>
            </div>
          </div>
        </div>

        {/* Bio */}
        {profile.aboutBio && (
          <div className="py-4 border-b border-slate-100 space-y-1">
            <h4 className="text-xs font-bold text-slate-900">About Agent</h4>
            <p className="text-xs text-slate-600 leading-relaxed font-medium">
              {profile.aboutBio}
            </p>
          </div>
        )}

        {/* Specializations & Locations */}
        <div className="py-4 space-y-3">
          {profile.specializations.length > 0 && (
            <div className="space-y-1">
              <h4 className="text-[11px] font-bold text-slate-700">Property Specializations:</h4>
              <div className="flex flex-wrap gap-1.5">
                {profile.specializations.map((spec) => (
                  <span
                    key={spec}
                    className="bg-amber-50 text-amber-900 text-[10px] font-bold px-2 py-0.5 rounded-md border border-amber-200/80"
                  >
                    {spec}
                  </span>
                ))}
              </div>
            </div>
          )}

          {profile.operatingLocations.length > 0 && (
            <div className="space-y-1">
              <h4 className="text-[11px] font-bold text-slate-700">Operating Localities:</h4>
              <div className="flex flex-wrap gap-1.5">
                {profile.operatingLocations.map((loc) => (
                  <span
                    key={loc}
                    className="bg-slate-100 text-slate-800 text-[10px] font-semibold px-2 py-0.5 rounded-md border border-slate-200"
                  >
                    📍 {loc}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Allowed Public Contact Action Buttons (Gated Reveal / Email) */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="flex-1 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black py-2.5 px-4 rounded-xl shadow-xs cursor-pointer text-center"
          >
            📞 Reveal Phone Number
          </button>
          <button
            type="button"
            className="flex-1 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold py-2.5 px-4 rounded-xl shadow-xs cursor-pointer text-center"
          >
            ✉️ Email Agent
          </button>
        </div>
      </div>
    </div>
  );
};
