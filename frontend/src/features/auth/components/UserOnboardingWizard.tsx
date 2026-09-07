import { useState } from 'react';
import { signOut } from '../../../lib/sessionStore';
import { Card } from '@buybuild/ui/Card';
import { Button } from '@buybuild/ui/Button';
import { Input } from '@buybuild/ui/Input';
import { Badge } from '@buybuild/ui/Badge';
import { BUYER_ROLE_DETAILS, CATEGORY_INTEREST_OPTIONS } from '../authFixtures';
import { completeOnboarding } from '../onboarding.client';
import type { BuyerRole, OnboardingWizardData, UserProfile } from '../types';

interface UserOnboardingWizardProps {
  initialRole?: BuyerRole;
  onCompleteOnboarding: (user: UserProfile) => void;
  onBackToLogin: () => void;
}

export function UserOnboardingWizard({
  initialRole = 'home_builder',
  onCompleteOnboarding,
  onBackToLogin,
}: UserOnboardingWizardProps) {
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [formData, setFormData] = useState<OnboardingWizardData>({
    role: initialRole,
    city: 'Hubballi–Dharwad',
    pincode: '580020',
    deliverySpeed: 'express',
    interestedCategories: ['Cement', 'TMT Steel', 'Architects', 'Residential Plots'],
    fullName: '',
    email: '',
    gstin: '',
    whatsappNotifications: true,
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [savedProfile, setSavedProfile] = useState<UserProfile | null>(null);

  const toggleCategory = (catId: string) => {
    setFormData((prev) => {
      const exists = prev.interestedCategories.includes(catId);
      return {
        ...prev,
        interestedCategories: exists
          ? prev.interestedCategories.filter((c) => c !== catId)
          : [...prev.interestedCategories, catId],
      };
    });
  };

  const validateStep = (step: number): boolean => {
    const errs: Record<string, string> = {};
    if (step === 2) {
      if (!formData.city.trim()) errs.city = 'City selection is required';
      if (!formData.pincode.trim() || formData.pincode.replace(/\D/g, '').length < 6) {
        errs.pincode = 'Valid 6-digit Pincode is required';
      }
    } else if (step === 3) {
      if (formData.interestedCategories.length === 0) {
        errs.categories = 'Please select at least one category of interest';
      }
    } else if (step === 4) {
      if (!formData.fullName.trim()) errs.fullName = 'Full legal name is required';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleNext = () => {
    if (!validateStep(currentStep)) return;
    // Leaving step 4 is the save. Advancing first would show "onboarding
    // complete" before anything was written, and then contradict it if the
    // request failed.
    if (currentStep === 4) {
      void handleFinalSubmit();
      return;
    }
    setCurrentStep((prev) => Math.min(prev + 1, 5));
  };

  const handleBack = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  const handleFinalSubmit = async () => {
    if (!validateStep(4)) return;

    setSaveError('');
    setIsSaving(true);
    try {
      // The server owns the identity. Previously this fabricated a user with
      // `user-${Date.now()}` and a hardcoded phone number, which meant the
      // profile the app went on to use was not the account that had just
      // signed in.
      const session = await completeOnboarding({
        buyerRole: formData.role,
        city: formData.city.trim(),
        pincode: formData.pincode.trim(),
        fullName: formData.fullName.trim(),
        deliverySpeed: formData.deliverySpeed,
        interestedCategories: formData.interestedCategories,
        whatsappNotifications: formData.whatsappNotifications,
        ...(formData.email.trim() ? { email: formData.email.trim() } : {}),
        ...(formData.gstin.trim() ? { gstin: formData.gstin.trim().toUpperCase() } : {}),
      });

      const completedProfile: UserProfile = {
        id: session.user.id,
        name: session.user.fullName ?? formData.fullName,
        phone: session.user.phone,
        email: formData.email.trim(),
        role: session.user.buyerRole ?? formData.role,
        city: formData.city,
        pincode: formData.pincode,
        deliverySpeed: formData.deliverySpeed,
        interestedCategories: formData.interestedCategories,
        gstin: formData.gstin || undefined,
        whatsappNotifications: formData.whatsappNotifications,
        isOnboarded: session.user.isOnboarded,
        createdAt: new Date().toISOString(),
      };

      setSavedProfile(completedProfile);
      setCurrentStep(5);
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : 'Could not save your details. Please try again.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto py-6" data-testid="user-onboarding-wizard">
      {/* Wizard Progress Indicator Header */}
      <div className="mb-6 bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-full bg-amber-500 text-brand-ink font-black text-sm flex items-center justify-center shadow-sm">
            {currentStep}
          </span>
          <div>
            <h2 className="font-heading font-black text-sm text-slate-900">
              Buyer Personalization Wizard
            </h2>
            <span className="text-xs text-slate-500 font-semibold">
              Step {currentStep} of 5 &bull; {Math.round((currentStep / 5) * 100)}% Completed
            </span>
          </div>
        </div>

        {/*
          Signs out rather than returning to the login form. The account exists
          from the moment the OTP is verified, so "exit" without ending the
          session left someone signed in but unfinished — bounced back here by
          the onboarding gate from wherever they went next, with no way to
          understand why.
        */}
        <button
          type="button"
          onClick={() => {
            void signOut().then(onBackToLogin);
          }}
          className="text-xs font-bold text-slate-500 hover:text-slate-900 underline cursor-pointer"
        >
          Sign out instead
        </button>
      </div>

      {/* Main Form Card */}
      <Card className="p-6 sm:p-8 shadow-xl border border-slate-200 bg-white text-left">
        {/* Step 1: Role Selection */}
        {currentStep === 1 && (
          <div className="space-y-6">
            <div className="space-y-1">
              <Badge
                variant="secondary"
                className="bg-amber-100 text-amber-900 font-black text-[10px]"
              >
                STEP 1 OF 5
              </Badge>
              <h1 className="font-heading font-black text-2xl text-slate-900">
                What is your primary goal on Buy &amp; Build?
              </h1>
              <p className="text-xs text-slate-600 font-medium">
                We personalize your marketplace recommendations, delivery options, and pricing based
                on your account type.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(Object.keys(BUYER_ROLE_DETAILS) as BuyerRole[]).map((key) => {
                const item = BUYER_ROLE_DETAILS[key];
                const isSelected = formData.role === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFormData({ ...formData, role: key })}
                    className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'border-amber-500 bg-amber-50/40 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-3xl">{item.icon}</span>
                        <Badge
                          variant="neutral"
                          className={
                            isSelected
                              ? 'bg-amber-500 text-brand-ink font-black text-[9px]'
                              : 'bg-slate-100 text-slate-700 text-[9px] font-bold'
                          }
                        >
                          {item.badge}
                        </Badge>
                      </div>

                      <div>
                        <h3 className="font-heading font-extrabold text-sm text-slate-900">
                          {item.title}
                        </h3>
                        <span className="text-[11px] text-amber-900 font-bold block">
                          {item.subtitle}
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-600 leading-relaxed font-medium pt-1">
                        {item.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 2: Location & Delivery Preferences */}
        {currentStep === 2 && (
          <div className="space-y-6">
            <div className="space-y-1">
              <Badge
                variant="secondary"
                className="bg-amber-100 text-amber-900 font-black text-[10px]"
              >
                STEP 2 OF 5
              </Badge>
              <h1 className="font-heading font-black text-2xl text-slate-900">
                Primary Location &amp; Freight Preferences
              </h1>
              <p className="text-xs text-slate-600 font-medium">
                Set your primary site location to view real-time delivery estimates and local trade
                providers.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label htmlFor="citySelect" className="block text-xs font-bold text-slate-800 mb-1">
                  Primary Market / City *
                </label>
                <select
                  id="citySelect"
                  value={formData.city}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  className="w-full p-3 rounded-xl border border-slate-300 bg-white font-bold text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="Hubballi–Dharwad">Hubballi–Dharwad (Karnataka)</option>
                  <option value="Bengaluru">Bengaluru (Karnataka)</option>
                  <option value="Mumbai">Mumbai (Maharashtra)</option>
                  <option value="Hyderabad">Hyderabad (Telangana)</option>
                  <option value="Pune">Pune (Maharashtra)</option>
                </select>
                {errors.city && (
                  <p className="text-xs text-rose-600 font-semibold mt-1">{errors.city}</p>
                )}
              </div>

              <div>
                <Input
                  label="Site Pincode *"
                  placeholder="580020"
                  maxLength={6}
                  value={formData.pincode}
                  onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
                  required
                />
                {errors.pincode && (
                  <p className="text-xs text-rose-600 font-semibold mt-1">{errors.pincode}</p>
                )}
              </div>

              <div className="space-y-2 pt-2">
                <label className="block text-xs font-bold text-slate-800">
                  Preferred Material Freight Mode
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { id: 'standard', title: 'Standard Freight', desc: '2–3 Days' },
                    { id: 'express', title: 'Express Site Dispatch', desc: 'Same Day / 24 Hours' },
                    { id: 'scheduled', title: 'Scheduled Bulk Freight', desc: 'Project Calendar' },
                  ].map((speed) => (
                    <button
                      key={speed.id}
                      type="button"
                      onClick={() =>
                        setFormData({
                          ...formData,
                          deliverySpeed: speed.id as 'standard' | 'express' | 'scheduled',
                        })
                      }
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        formData.deliverySpeed === speed.id
                          ? 'border-amber-500 bg-amber-50/50 text-slate-900'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span className="font-extrabold text-xs block">{speed.title}</span>
                      <span className="text-[10px] text-amber-900 font-bold">{speed.desc}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Categories of Interest */}
        {currentStep === 3 && (
          <div className="space-y-6">
            <div className="space-y-1">
              <Badge
                variant="secondary"
                className="bg-amber-100 text-amber-900 font-black text-[10px]"
              >
                STEP 3 OF 5
              </Badge>
              <h1 className="font-heading font-black text-2xl text-slate-900">
                What categories are you looking for?
              </h1>
              <p className="text-xs text-slate-600 font-medium">
                Select your materials, property types, or trade services to personalize your
                homepage feed.
              </p>
            </div>

            {errors.categories && (
              <p className="text-xs text-rose-600 font-semibold p-2 bg-rose-50 border border-rose-200 rounded-lg">
                {errors.categories}
              </p>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {CATEGORY_INTEREST_OPTIONS.map((item) => {
                const isSelected = formData.interestedCategories.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleCategory(item.id)}
                    className={`p-3 rounded-xl border text-xs font-extrabold text-left flex items-center gap-2 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-amber-500 bg-amber-500 text-brand-ink shadow-sm'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span>{item.icon}</span>
                    <span className="flex-1 truncate">{item.label}</span>
                    {isSelected && <span className="font-black text-slate-950">✓</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 4: Personal Profile & Contact */}
        {currentStep === 4 && (
          <div className="space-y-6">
            <div className="space-y-1">
              <Badge
                variant="secondary"
                className="bg-amber-100 text-amber-900 font-black text-[10px]"
              >
                STEP 4 OF 5
              </Badge>
              <h1 className="font-heading font-black text-2xl text-slate-900">
                Profile &amp; Notification Details
              </h1>
              <p className="text-xs text-slate-600 font-medium">
                Enter your details to finalize your Buy &amp; Build buyer account.
              </p>
            </div>

            <div className="space-y-4">
              <Input
                label="Full Legal Name *"
                placeholder="Rajesh Kumar"
                value={formData.fullName}
                onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                required
              />
              {errors.fullName && (
                <p className="text-xs text-rose-600 font-semibold">{errors.fullName}</p>
              )}

              <Input
                label="Email Address (Optional)"
                type="email"
                placeholder="rajesh@example.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              />

              <Input
                label="GSTIN for Tax Invoice (Optional)"
                placeholder="29ABCDE1234F1Z5"
                value={formData.gstin}
                onChange={(e) => setFormData({ ...formData, gstin: e.target.value.toUpperCase() })}
              />

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <label className="flex items-center gap-3 cursor-pointer text-xs font-bold text-slate-900">
                  <input
                    type="checkbox"
                    checked={formData.whatsappNotifications}
                    onChange={(e) =>
                      setFormData({ ...formData, whatsappNotifications: e.target.checked })
                    }
                    className="w-4 h-4 accent-amber-500 rounded"
                  />
                  <span>
                    Receive WhatsApp notifications for order dispatches &amp; lead unlocks
                  </span>
                </label>
                <p className="text-[11px] text-slate-500 font-medium pl-7">
                  We respect your privacy and never share your mobile number without direct
                  authorization.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Step 5: Completion & Customized Gateway */}
        {currentStep === 5 && (
          <div className="space-y-6 text-center py-2">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-800 text-3xl font-black mx-auto flex items-center justify-center shadow-sm">
              ✓
            </div>

            <div className="space-y-2">
              <Badge
                variant="secondary"
                className="bg-emerald-100 text-emerald-900 font-black text-[10px]"
              >
                ONBOARDING COMPLETE!
              </Badge>
              <h1 className="font-heading font-black text-2xl text-slate-900">
                Welcome to Buy &amp; Build, {formData.fullName || 'Verified Buyer'}!
              </h1>
              <p className="text-xs text-slate-600 font-medium max-w-md mx-auto">
                Your buyer account has been customized for{' '}
                <strong className="text-slate-900">
                  {formData.city} ({formData.pincode})
                </strong>
                .
              </p>
            </div>

            {/* Summary Box */}
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-left space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-amber-200/60 pb-2">
                <span className="font-extrabold text-amber-950">Buyer Role:</span>
                <span className="font-black text-amber-900 uppercase">
                  {formData.role.replace('_', ' ')}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-amber-200/60 pb-2">
                <span className="font-extrabold text-amber-950">Primary Location:</span>
                <span className="font-bold text-amber-900">
                  {formData.city} ({formData.pincode})
                </span>
              </div>
              <div>
                <span className="font-extrabold text-amber-950 block mb-1">
                  Categories of Interest:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {formData.interestedCategories.map((c) => (
                    <span
                      key={c}
                      className="bg-amber-200/80 text-amber-950 font-black text-[10px] px-2 py-0.5 rounded-md"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Gateway Navigation Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <Button
                variant="primary"
                onClick={() => savedProfile && onCompleteOnboarding(savedProfile)}
                className="w-full bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs py-3 border-none shadow-sm"
              >
                Go to Account Dashboard →
              </Button>
              <a
                href="/"
                className="inline-flex items-center justify-center p-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 transition-colors"
              >
                Explore Marketplace Home
              </a>
            </div>
          </div>
        )}

        {saveError && currentStep < 5 && (
          <div
            role="alert"
            className="mt-6 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold"
          >
            {saveError}
          </div>
        )}

        {/* Wizard Controls Footer (For Steps 1-4) */}
        {currentStep < 5 && (
          <div className="flex items-center justify-between pt-6 border-t border-slate-200 mt-6">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={currentStep === 1 ? onBackToLogin : handleBack}
              className="text-xs font-bold"
            >
              ← {currentStep === 1 ? 'Back to Login' : 'Back'}
            </Button>

            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleNext}
              isLoading={isSaving}
              className="bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs px-6 border-none shadow-sm"
            >
              {currentStep === 4 ? 'Review & Complete →' : 'Continue →'}
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
