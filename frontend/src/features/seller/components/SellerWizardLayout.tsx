import { Link } from 'react-router';
import type { SellerApplication } from '../types';

interface SellerWizardLayoutProps {
  activeStep: number; // 1 to 7
  application: SellerApplication;
  onNavigateStep: (step: number) => void;
  onSaveAndContinueLater: () => void;
  children: React.ReactNode;
}

export function SellerWizardLayout({
  activeStep,
  application,
  onNavigateStep,
  onSaveAndContinueLater,
  children,
}: SellerWizardLayoutProps) {
  const isMaterialsSelected = application.selling.selectedTypes.includes('materials');

  // Define total visible steps based on whether Materials is selected
  const steps = [
    { id: 1, label: 'Account', icon: '👤' },
    { id: 2, label: 'Selling Type', icon: '🛒' },
    { id: 3, label: 'Identity', icon: '🛡️' },
    ...(isMaterialsSelected
      ? [
          { id: 4, label: 'Business Profile', icon: '🏢' },
          { id: 5, label: 'Bank Details', icon: '🏛️' },
        ]
      : []),
    { id: 6, label: 'Review', icon: '📝' },
    { id: 7, label: 'Status', icon: '📊' },
  ];

  // Calculate percentage
  const currentStepIndex = steps.findIndex((s) => s.id === activeStep);
  const progressPercent = Math.round(
    ((currentStepIndex >= 0 ? currentStepIndex + 1 : 1) / steps.length) * 100,
  );

  return (
    <div className="w-full bg-slate-50 min-h-screen" data-testid="seller-wizard">
      {/* Sleek Sub-Header Strip (No Header Duplication) */}
      <div className="bg-slate-900 text-slate-300 border-b border-slate-800 px-4 sm:px-6 lg:px-8 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-amber-400">Seller Centre</span>
            <span className="text-slate-600">/</span>
            <span className="font-bold text-white">Onboarding Wizard</span>
          </div>
          <div className="flex items-center gap-3 font-bold">
            <button
              type="button"
              onClick={onSaveAndContinueLater}
              className="text-slate-300 hover:text-white border border-slate-700 px-3 py-1 rounded-lg bg-slate-800"
            >
              Save &amp; Continue Later
            </button>
            <Link to="/seller" className="text-slate-400 hover:text-slate-200">
              Exit Wizard
            </Link>
          </div>
        </div>
      </div>

      {/* Main 2-Column Desktop / 1-Column Mobile Layout */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 items-start">
          {/* Left Column: Persistent Onboarding Progress Sidebar (Desktop) */}
          <aside className="lg:col-span-1 bg-white rounded-2xl border border-slate-200 p-5 space-y-6 shadow-sm sticky top-24">
            <div className="text-center space-y-2 border-b border-slate-100 pb-4">
              <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-900 mx-auto flex items-center justify-center text-xl font-black">
                📋
              </div>
              <h3 className="font-heading font-extrabold text-sm text-slate-900">
                Onboarding Progress
              </h3>
              <p className="text-xs text-slate-500 font-semibold">{progressPercent}% Completed</p>
              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-amber-500 h-full transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {/* Nav Steps List */}
            <nav className="space-y-1">
              {steps.map((st) => {
                const isActive = st.id === activeStep;
                const isCompleted = activeStep > st.id || activeStep === 7;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      if (isCompleted || isActive) onNavigateStep(st.id);
                    }}
                    disabled={!isCompleted && !isActive}
                    className={`w-full p-2.5 rounded-xl text-xs font-bold flex items-center gap-3 transition-colors text-left ${
                      isActive
                        ? 'bg-amber-500 text-brand-ink font-black shadow-sm'
                        : isCompleted
                          ? 'bg-emerald-50 text-emerald-950 hover:bg-emerald-100 cursor-pointer'
                          : 'text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <span className="text-base">{st.icon}</span>
                    <span className="flex-1 truncate">{st.label}</span>
                    {isCompleted && !isActive && (
                      <span className="text-emerald-600 font-black">✓</span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="pt-4 border-t border-slate-100 text-center">
              <button
                type="button"
                onClick={onSaveAndContinueLater}
                className="w-full text-xs font-bold text-slate-600 hover:text-slate-900 border border-slate-300 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors"
              >
                Finish Later
              </button>
            </div>
          </aside>

          {/* Right Column: Active Step Form */}
          <main className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
