import { useEffect, useState } from 'react';
import { Card } from '@buybuild/ui/Card';
import { Button } from '@buybuild/ui/Button';
import { Input } from '@buybuild/ui/Input';
import { Badge } from '@buybuild/ui/Badge';

export function AuthPage() {
  const [step, setStep] = useState<'phone' | 'otp' | 'success'>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [role, setRole] = useState<'buyer' | 'seller'>('buyer');
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = 'Sign In / Register — Buy N Build';
  }, []);

  const handleSendOTP = (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone || phone.replace(/\D/g, '').length < 10) {
      setError('Please enter a valid 10-digit mobile number');
      return;
    }
    setError('');
    setStep('otp');
  };

  const handleVerifyOTP = (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length !== 6) {
      setError('Please enter a 6-digit OTP code');
      return;
    }
    setError('');
    setStep('success');
  };

  return (
    <div className="py-12 px-4 max-w-md mx-auto" data-testid="auth-page">
      <Card className="text-center">
        <Badge variant="primary" className="mb-3">
          BUY N BUILD AUTHENTICATION
        </Badge>

        <h1 className="font-heading font-extrabold text-2xl text-on-surface mb-2">
          {step === 'phone' && 'Welcome to Buy N Build'}
          {step === 'otp' && 'Enter Verification Code'}
          {step === 'success' && 'Account Verified!'}
        </h1>

        <p className="text-xs text-on-surface-variant mb-6">
          {step === 'phone' && 'Enter your mobile number to sign in or create an account.'}
          {step === 'otp' && `We sent a 6-digit OTP to +91 ${phone}.`}
          {step === 'success' && 'You have successfully signed in to Buy N Build.'}
        </p>

        {error && (
          <div className="mb-4 p-3 bg-error-container/20 text-on-error-container text-xs font-semibold rounded-lg border border-error-container">
            {error}
          </div>
        )}

        {step === 'phone' && (
          <form onSubmit={handleSendOTP} className="space-y-4 text-left">
            <Input
              label="Mobile Number"
              placeholder="98450 12345"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />

            <div className="space-y-1">
              <label className="text-xs font-semibold text-on-surface-variant">Account Type</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRole('buyer')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    role === 'buyer'
                      ? 'bg-primary-container text-on-primary-container border-primary-container'
                      : 'bg-surface text-on-surface-variant border-outline-variant'
                  }`}
                >
                  Buyer / Builder
                </button>
                <button
                  type="button"
                  onClick={() => setRole('seller')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    role === 'seller'
                      ? 'bg-secondary-container text-on-secondary-container border-secondary-container'
                      : 'bg-surface text-on-surface-variant border-outline-variant'
                  }`}
                >
                  Seller / Provider
                </button>
              </div>
            </div>

            <Button type="submit" variant="primary" className="w-full">
              Get OTP Verification Code
            </Button>
          </form>
        )}

        {step === 'otp' && (
          <form onSubmit={handleVerifyOTP} className="space-y-4 text-left">
            <Input
              label="6-Digit OTP"
              placeholder="123456"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              required
            />

            <Button type="submit" variant="primary" className="w-full">
              Verify &amp; Continue
            </Button>

            <button
              type="button"
              onClick={() => setStep('phone')}
              className="text-xs text-primary-container font-semibold hover:underline block w-full text-center cursor-pointer"
            >
              Edit Mobile Number
            </button>
          </form>
        )}

        {step === 'success' && (
          <div className="space-y-4 pt-2">
            <div className="text-4xl text-primary-container">✓</div>
            <p className="text-xs text-on-surface font-semibold">
              Signed in as <span className="text-primary-container">{role.toUpperCase()}</span>
            </p>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                setStep('phone');
                setPhone('');
                setOtp('');
              }}
            >
              Sign Out / Reset
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
