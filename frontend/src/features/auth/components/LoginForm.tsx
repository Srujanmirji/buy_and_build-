import { useState } from 'react';
import { Card } from '@buybuild/ui/Card';
import { Button } from '@buybuild/ui/Button';
import { Input } from '@buybuild/ui/Input';
import { Badge } from '@buybuild/ui/Badge';
import { Modal } from '@buybuild/ui/Modal';
import { DEMO_USER_PROFILES } from '../authFixtures';
import type { AuthTab, BuyerRole, UserProfile } from '../types';

interface LoginFormProps {
  onLoginSuccess: (user: UserProfile, isNewUser?: boolean) => void;
  onStartOnboarding: (role?: BuyerRole) => void;
}

export function LoginForm({ onLoginSuccess, onStartOnboarding }: LoginFormProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>('phone');
  const [phone, setPhone] = useState('');
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);

  // Send OTP handler
  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      setError('Please enter a valid 10-digit mobile number');
      return;
    }
    setError('');
    setOtpStep(true);
  };

  // Verify OTP handler
  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (otpCode !== '123456' && otpCode.length !== 6) {
      setError('Invalid OTP code. For demo, use 123456');
      return;
    }
    setError('');

    // Construct user profile
    const user: UserProfile = {
      id: `user-${Date.now()}`,
      name: 'New Verified Buyer',
      phone: `+91 ${phone}`,
      email: `${phone}@buybuild.user`,
      role: 'home_builder',
      city: 'Hubballi–Dharwad',
      pincode: '580020',
      deliverySpeed: 'standard',
      interestedCategories: ['Cement', 'TMT Steel', 'Architects'],
      whatsappNotifications: true,
      isOnboarded: false,
      createdAt: new Date().toISOString(),
    };

    onLoginSuccess(user, true);
  };

  // Email login handler
  const handleEmailLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.includes('@')) {
      setError('Please enter a valid email address');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    setError('');

    const user: UserProfile = {
      id: `user-${Date.now()}`,
      name: email.split('@')[0],
      phone: '+91 98450 12345',
      email: email,
      role: 'home_builder',
      city: 'Hubballi–Dharwad',
      pincode: '580020',
      deliverySpeed: 'standard',
      interestedCategories: ['Cement', 'TMT Steel'],
      whatsappNotifications: true,
      isOnboarded: true,
      createdAt: new Date().toISOString(),
    };

    onLoginSuccess(user, false);
  };

  // Quick Demo Account Login
  const handleDemoSelect = (roleKey: BuyerRole) => {
    const demoUser = DEMO_USER_PROFILES[roleKey];
    onLoginSuccess(demoUser, !demoUser.isOnboarded);
  };

  return (
    <Card className="p-6 sm:p-8 max-w-md mx-auto shadow-xl border border-slate-200 bg-white">
      {/* Header Eyebrow */}
      <div className="text-center space-y-2 mb-6">
        <Badge
          variant="secondary"
          className="bg-amber-100 text-amber-900 font-extrabold text-[10px] uppercase tracking-wider px-3 py-1"
        >
          BUY &amp; BUILD AUTHENTICATION
        </Badge>
        <h1 className="font-heading font-extrabold text-2xl text-slate-900">
          Welcome to Buy &amp; Build
        </h1>
        <p className="text-xs text-slate-600 font-medium leading-relaxed">
          Sign in to access material orders, property contacts, trade services, and site deliveries.
        </p>
      </div>

      {/* Tabs Switcher: Phone OTP vs Email vs Demo */}
      <div className="flex rounded-xl bg-slate-100 p-1 mb-6 border border-slate-200">
        <button
          type="button"
          onClick={() => {
            setActiveTab('phone');
            setOtpStep(false);
            setError('');
          }}
          className={`flex-1 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
            activeTab === 'phone'
              ? 'bg-amber-500 text-brand-ink shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          📱 Mobile OTP
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('email');
            setError('');
          }}
          className={`flex-1 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
            activeTab === 'email'
              ? 'bg-amber-500 text-brand-ink shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          📧 Email
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('demo');
            setError('');
          }}
          className={`flex-1 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
            activeTab === 'demo'
              ? 'bg-amber-500 text-brand-ink shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          ⚡ Quick Demo
        </button>
      </div>

      {/* Error Display */}
      {error && (
        <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-900 text-xs font-semibold flex items-center gap-2">
          <span>⚠️</span>
          <span>{error}</span>
        </div>
      )}

      {/* Tab 1: Mobile OTP Form */}
      {activeTab === 'phone' && (
        <div>
          {!otpStep ? (
            <form onSubmit={handleSendOtp} className="space-y-4 text-left">
              <div>
                <label htmlFor="phoneInput" className="block text-xs font-bold text-slate-800 mb-1">
                  10-Digit Mobile Number *
                </label>
                <div className="flex gap-2">
                  <span className="inline-flex items-center px-3 rounded-lg border border-slate-300 bg-slate-100 text-xs font-bold text-slate-700">
                    +91
                  </span>
                  <Input
                    id="phoneInput"
                    placeholder="98450 12345"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                    maxLength={10}
                    className="flex-1 font-semibold"
                  />
                </div>
              </div>

              <Button
                type="submit"
                variant="primary"
                className="w-full bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs py-3 border-none shadow-sm"
              >
                Send Verification OTP →
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4 text-left">
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 space-y-1 text-xs">
                <span className="font-extrabold text-amber-950 block">OTP Sent to +91 {phone}</span>
                <p className="text-amber-900 text-[11px] font-medium">
                  Enter 6-digit code (Use test code <strong className="font-black">123456</strong>)
                </p>
              </div>

              <Input
                label="6-Digit OTP Code *"
                placeholder="123456"
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                required
                className="text-center font-black tracking-widest text-lg"
              />

              <Button
                type="submit"
                variant="primary"
                className="w-full bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs py-3 border-none shadow-sm"
              >
                Verify &amp; Continue →
              </Button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => setOtpStep(false)}
                  className="font-bold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  Edit Mobile Number
                </button>
                <button
                  type="button"
                  onClick={() => setError('A new OTP has been sent to your mobile (Use 123456)')}
                  className="font-bold text-amber-700 hover:text-amber-900 cursor-pointer"
                >
                  Resend OTP
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Tab 2: Email & Password Form */}
      {activeTab === 'email' && (
        <form onSubmit={handleEmailLogin} className="space-y-4 text-left">
          <Input
            label="Email Address *"
            type="email"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="emailPassword" className="block text-xs font-bold text-slate-800">
                Password *
              </label>
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            <Input
              id="emailPassword"
              type={showPassword ? 'text' : 'password'}
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <div className="flex items-center justify-between text-xs">
            <label className="flex items-center gap-2 cursor-pointer text-slate-700 font-semibold">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 accent-amber-500 rounded"
              />
              Remember me
            </label>

            <button
              type="button"
              onClick={() => {
                setForgotSent(false);
                setForgotModalOpen(true);
              }}
              className="font-bold text-amber-700 hover:text-amber-900 cursor-pointer"
            >
              Forgot Password?
            </button>
          </div>

          <Button
            type="submit"
            variant="primary"
            className="w-full bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs py-3 border-none shadow-sm"
          >
            Sign In with Email →
          </Button>
        </form>
      )}

      {/* Tab 3: Quick Demo Account Switcher */}
      {activeTab === 'demo' && (
        <div className="space-y-3 text-left">
          <p className="text-xs font-semibold text-slate-600 mb-2">
            Select a pre-configured persona to test buyer onboarding &amp; account features:
          </p>

          <button
            type="button"
            onClick={() => handleDemoSelect('home_builder')}
            className="w-full p-3 rounded-xl border border-slate-200 hover:border-amber-500 bg-slate-50 hover:bg-amber-50/50 transition-all text-left flex items-center justify-between cursor-pointer group"
          >
            <div className="flex items-center gap-3">
              <span className="text-2xl">🏡</span>
              <div>
                <span className="font-heading font-extrabold text-xs text-slate-900 block group-hover:text-amber-900">
                  Individual Home Builder
                </span>
                <span className="text-[11px] text-slate-500 font-medium">
                  Rajesh Kumar (Hubballi)
                </span>
              </div>
            </div>
            <span className="text-xs font-bold text-amber-600">Sign In →</span>
          </button>

          <button
            type="button"
            onClick={() => handleDemoSelect('contractor_pro')}
            className="w-full p-3 rounded-xl border border-slate-200 hover:border-amber-500 bg-slate-50 hover:bg-amber-50/50 transition-all text-left flex items-center justify-between cursor-pointer group"
          >
            <div className="flex items-center gap-3">
              <span className="text-2xl">🏗️</span>
              <div>
                <span className="font-heading font-extrabold text-xs text-slate-900 block group-hover:text-amber-900">
                  Pro Contractor / Engineer
                </span>
                <span className="text-[11px] text-slate-500 font-medium">
                  Vidyadhar Patil (GST verified)
                </span>
              </div>
            </div>
            <span className="text-xs font-bold text-amber-600">Sign In →</span>
          </button>

          <button
            type="button"
            onClick={() => handleDemoSelect('property_investor')}
            className="w-full p-3 rounded-xl border border-slate-200 hover:border-amber-500 bg-slate-50 hover:bg-amber-50/50 transition-all text-left flex items-center justify-between cursor-pointer group"
          >
            <div className="flex items-center gap-3">
              <span className="text-2xl">🏢</span>
              <div>
                <span className="font-heading font-extrabold text-xs text-slate-900 block group-hover:text-amber-900">
                  Property Buyer / Investor
                </span>
                <span className="text-[11px] text-slate-500 font-medium">
                  Priya Sharma (Bengaluru)
                </span>
              </div>
            </div>
            <span className="text-xs font-bold text-amber-600">Sign In →</span>
          </button>
        </div>
      )}

      {/* Social Sign-In Mockups */}
      <div className="mt-6 pt-6 border-t border-slate-200 space-y-4">
        <div className="relative text-center">
          <span className="bg-white px-3 text-[11px] font-bold text-slate-400 uppercase tracking-wider relative z-10">
            Or Sign In With
          </span>
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-200" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => handleDemoSelect('home_builder')}
            className="py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <span>🌐</span>
            <span>Google</span>
          </button>
          <button
            type="button"
            onClick={() => handleDemoSelect('contractor_pro')}
            className="py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <span>💬</span>
            <span>WhatsApp</span>
          </button>
        </div>
      </div>

      {/* Link to Onboarding Wizard & Seller Onboarding */}
      <div className="mt-6 pt-4 border-t border-slate-100 text-center space-y-2">
        <p className="text-xs text-slate-600 font-medium">
          New to Buy &amp; Build?{' '}
          <button
            type="button"
            onClick={() => onStartOnboarding()}
            className="font-bold text-amber-600 hover:text-amber-800 underline cursor-pointer"
          >
            Start Buyer Personalization Wizard
          </button>
        </p>

        <p className="text-[11px] text-slate-500 font-medium">
          Want to sell materials or list properties?{' '}
          <a href="/seller" className="font-bold text-slate-800 hover:underline">
            Become a Seller →
          </a>
        </p>
      </div>

      {/* Forgot Password Modal */}
      <Modal
        isOpen={forgotModalOpen}
        onClose={() => setForgotModalOpen(false)}
        title="Reset Account Password"
      >
        <div className="space-y-4 text-left">
          {!forgotSent ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setForgotSent(true);
              }}
              className="space-y-4"
            >
              <p className="text-xs text-slate-600 font-medium">
                Enter your registered email address or mobile number. We will send you a password
                reset link.
              </p>

              <Input
                label="Registered Email or Phone"
                placeholder="name@example.com"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                required
              />

              <div className="flex justify-end gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setForgotModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  className="bg-amber-500 text-brand-ink font-black border-none"
                >
                  Send Reset Link
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-4 text-center py-2">
              <div className="text-3xl text-emerald-600">✓</div>
              <p className="text-xs font-bold text-slate-900">
                Password reset link sent to {forgotEmail || 'your email'}!
              </p>
              <Button
                variant="primary"
                size="sm"
                className="w-full bg-amber-500 text-brand-ink font-black border-none"
                onClick={() => setForgotModalOpen(false)}
              >
                Back to Sign In
              </Button>
            </div>
          )}
        </div>
      </Modal>
    </Card>
  );
}
