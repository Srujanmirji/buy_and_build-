import { useState } from 'react';
import { Input } from '@buybuild/ui/Input';
import { Button } from '@buybuild/ui/Button';
import { Badge } from '@buybuild/ui/Badge';
import { Link } from 'react-router';
import type { SellerAccountForm } from '../../types';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';

interface AccountStepProps {
  initialData: SellerAccountForm;
  onNext: (data: SellerAccountForm) => void;
  onSaveDraft: (data: SellerAccountForm) => void;
}

export function AccountStep({ initialData, onNext, onSaveDraft }: AccountStepProps) {
  const [formData, setFormData] = useState<SellerAccountForm>(initialData);
  const [showPassword, setShowPassword] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpVerified, setOtpVerified] = useState(initialData.isMobileVerified);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!formData.fullName.trim()) {
      errs.fullName = 'Full legal name is required';
    }
    if (!formData.mobile.trim() || formData.mobile.replace(/\D/g, '').length < 10) {
      errs.mobile = 'Valid 10-digit mobile number is required';
    }
    if (!formData.email.trim() || !formData.email.includes('@')) {
      errs.email = 'Valid email address is required';
    }
    if (!formData.password || formData.password.length < 8) {
      errs.password = 'Password must be at least 8 characters long';
    }
    if (formData.password !== formData.confirmPassword) {
      errs.confirmPassword = 'Passwords do not match';
    }
    if (!formData.acceptedTerms) {
      errs.acceptedTerms = 'You must accept the Terms of Service and Privacy Policy';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSendOtp = () => {
    if (!formData.mobile || formData.mobile.replace(/\D/g, '').length < 10) {
      setErrors((prev) => ({ ...prev, mobile: 'Enter a valid 10-digit mobile number first' }));
      return;
    }
    setOtpSent(true);
    setErrors((prev) => ({ ...prev, mobile: '' }));
  };

  const handleVerifyOtp = () => {
    if (otpCode.length === 6) {
      setOtpVerified(true);
      setFormData((prev) => ({ ...prev, isMobileVerified: true }));
    } else {
      setErrors((prev) => ({ ...prev, otp: 'Enter 6-digit OTP code (e.g. 123456)' }));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validate()) {
      onNext(formData);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="step-account">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-black text-2xl text-slate-900">Create Seller Account</h2>
        <p className="text-xs text-slate-500 font-medium mt-1">
          Enter your legal credentials below to start selling on Construction Seller Center.
        </p>
      </div>

      <div className="space-y-4">
        <div>
          <label htmlFor="fullName" className="block text-xs font-bold text-slate-800 mb-1">
            Full Legal Name *
          </label>
          <Input
            id="fullName"
            value={formData.fullName}
            onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
            placeholder="Robert Sterling"
          />
          {errors.fullName && (
            <p className="text-xs text-rose-600 font-semibold mt-1">{errors.fullName}</p>
          )}
        </div>

        <div>
          <label htmlFor="mobile" className="block text-xs font-bold text-slate-800 mb-1">
            Mobile Number *
          </label>
          <div className="flex gap-2">
            <Input
              id="mobile"
              value={formData.mobile}
              onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
              placeholder="+91 98450 99887"
              className="flex-1"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSendOtp}
              disabled={otpVerified}
              className="text-xs font-bold shrink-0"
            >
              {otpVerified ? (
                <>
                  <MarketplaceIcon name="check" className="mr-1 h-3.5 w-3.5" />
                  Verified
                </>
              ) : otpSent ? (
                'Resend OTP'
              ) : (
                'Send OTP'
              )}
            </Button>
          </div>
          {errors.mobile && (
            <p className="text-xs text-rose-600 font-semibold mt-1">{errors.mobile}</p>
          )}

          {otpSent && !otpVerified && (
            <div className="mt-3 p-3 bg-amber-50 rounded-xl border border-amber-200 space-y-2">
              <span className="text-[11px] font-bold text-amber-900 block">
                Enter 6-Digit Mock Verification Code (Use 123456)
              </span>
              <div className="flex gap-2">
                <Input
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  maxLength={6}
                  className="w-36 text-center font-bold tracking-widest"
                />
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleVerifyOtp}
                  className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink border-none"
                >
                  Verify OTP
                </Button>
              </div>
              {errors.otp && <p className="text-xs text-rose-600 font-semibold">{errors.otp}</p>}
            </div>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="email" className="block text-xs font-bold text-slate-800">
              Email Address *
            </label>
            <Badge
              variant="secondary"
              className="bg-emerald-100 text-emerald-900 text-[10px] font-bold"
            >
              <MarketplaceIcon name="check" className="mr-1 inline h-3 w-3 align-text-bottom" />
              Verified
            </Badge>
          </div>
          <Input
            id="email"
            type="email"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            placeholder="robert.sterling@example.com"
          />
          {errors.email && (
            <p className="text-xs text-rose-600 font-semibold mt-1">{errors.email}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="password" className="block text-xs font-bold text-slate-800">
                Password *
              </label>
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="text-[11px] font-bold text-slate-500 hover:text-slate-800"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              value={formData.password || ''}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              placeholder="Create strong password"
            />
            {errors.password && (
              <p className="text-xs text-rose-600 font-semibold mt-1">{errors.password}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="confirmPassword"
              className="block text-xs font-bold text-slate-800 mb-1"
            >
              Confirm Password *
            </label>
            <Input
              id="confirmPassword"
              type={showPassword ? 'text' : 'password'}
              value={formData.confirmPassword || ''}
              onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
              placeholder="Confirm password"
            />
            {errors.confirmPassword && (
              <p className="text-xs text-rose-600 font-semibold mt-1">{errors.confirmPassword}</p>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="preferredLanguage"
            className="block text-xs font-bold text-slate-800 mb-1"
          >
            Preferred Communication Language
          </label>
          <select
            id="preferredLanguage"
            value={formData.preferredLanguage}
            onChange={(e) => setFormData({ ...formData, preferredLanguage: e.target.value })}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
            <option value="English">English</option>
            <option value="Kannada">Kannada (ಕನ್ನಡ)</option>
            <option value="Hindi">Hindi (हिंदी)</option>
            <option value="Telugu">Telugu (తెలుగు)</option>
          </select>
        </div>

        <div className="pt-2">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={formData.acceptedTerms}
              onChange={(e) => setFormData({ ...formData, acceptedTerms: e.target.checked })}
              className="mt-0.5 w-4 h-4 accent-amber-500 rounded"
            />
            <span className="text-xs text-slate-600 font-medium leading-relaxed">
              I agree to the{' '}
              <a href="#terms" className="text-amber-600 font-bold underline">
                Terms of Service
              </a>{' '}
              and{' '}
              <a href="#privacy" className="text-amber-600 font-bold underline">
                Privacy Policy
              </a>{' '}
              of Buy &amp; Build Construction Seller Center.
            </span>
          </label>
          {errors.acceptedTerms && (
            <p className="text-xs text-rose-600 font-semibold mt-1">{errors.acceptedTerms}</p>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between pt-6 border-t border-slate-200">
        <Link to="/auth" className="text-xs font-bold text-slate-600 hover:text-slate-900">
          Already have a seller account? <span className="text-amber-600 underline">Sign In</span>
        </Link>

        <div className="flex gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onSaveDraft(formData)}
            className="text-xs font-bold"
          >
            Save Draft
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink px-6 border-none"
          >
            Continue →
          </Button>
        </div>
      </div>
    </form>
  );
}
