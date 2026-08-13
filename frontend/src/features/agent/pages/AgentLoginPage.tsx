import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '@buybuild/ui/Button';

export function AgentLoginPage() {
  const navigate = useNavigate();
  const [authMode, setAuthMode] = useState<'mobile' | 'email'>('mobile');
  const [inputValue, setInputValue] = useState('');

  useEffect(() => {
    document.title = 'Agent Sign In — Buy N Build Agent Centre';
  }, []);

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Integrated mock auth entry: navigate directly to onboarding or application status
    navigate('/agent/onboarding/agent-type');
  };

  return (
    <div
      className="bg-slate-50 min-h-screen flex items-center justify-center p-4"
      data-testid="agent-login-page"
    >
      <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 shadow-xl space-y-6">
        <div className="text-center space-y-2">
          <Link
            to="/"
            className="inline-flex items-center gap-2 font-heading font-black text-slate-900 text-xl"
          >
            <span>Buy N Build</span>
            <span className="bg-amber-500 text-slate-950 text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
              AGENT CENTRE
            </span>
          </Link>
          <h1 className="font-heading font-black text-2xl text-slate-900 pt-2">
            Sign In to Agent Centre
          </h1>
          <p className="text-xs text-slate-600 font-medium leading-relaxed">
            Your existing Buy &amp; Build account can also be used for your Agent application.
          </p>
        </div>

        {/* Toggle Login Method */}
        <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold">
          <button
            type="button"
            onClick={() => setAuthMode('mobile')}
            className={`flex-1 py-2 rounded-lg transition-colors cursor-pointer ${
              authMode === 'mobile'
                ? 'bg-white text-slate-900 shadow-2xs font-extrabold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            📱 Mobile Number
          </button>
          <button
            type="button"
            onClick={() => setAuthMode('email')}
            className={`flex-1 py-2 rounded-lg transition-colors cursor-pointer ${
              authMode === 'email'
                ? 'bg-white text-slate-900 shadow-2xs font-extrabold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ✉️ Email Address
          </button>
        </div>

        <form onSubmit={handleLoginSubmit} className="space-y-4">
          {authMode === 'mobile' ? (
            <div className="space-y-1.5">
              <label
                htmlFor="agent-login-mobile"
                className="block text-xs font-bold text-slate-800"
              >
                Mobile Number
              </label>
              <input
                id="agent-login-mobile"
                type="tel"
                required
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <label htmlFor="agent-login-email" className="block text-xs font-bold text-slate-800">
                Email Address
              </label>
              <input
                id="agent-login-email"
                type="email"
                required
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="agent@example.com"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
              />
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black rounded-xl text-sm shadow-md cursor-pointer"
          >
            Continue with {authMode === 'mobile' ? 'Mobile' : 'Email'} →
          </Button>
        </form>

        <div className="space-y-3 pt-2 text-center text-xs font-bold border-t border-slate-100">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate('/agent/onboarding/account')}
              className="text-amber-700 hover:underline cursor-pointer"
            >
              Continue Existing Application
            </button>
            <button
              type="button"
              onClick={() => alert('Password reset link sent to your registered email.')}
              className="text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Forgot Password?
            </button>
          </div>

          <div className="pt-2 flex items-center justify-between text-slate-500 font-medium">
            <Link to="/auth" className="hover:text-slate-900 underline">
              Create New Account
            </Link>
            <Link to="/properties" className="hover:text-slate-900 underline">
              Return to Marketplace
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
