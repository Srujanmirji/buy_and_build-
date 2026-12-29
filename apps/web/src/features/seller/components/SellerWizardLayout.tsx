import { Link } from 'react-router';
import { isStepDone, type WizardStep, type WizardStepName } from '../wizard-steps';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

interface SellerWizardLayoutProps {
  /** The steps this application has, in order (wizard-steps.ts). */
  steps: WizardStep[];
  activeStep: WizardStepName;
  onNavigateStep: (step: WizardStepName) => void;
  onSaveAndContinueLater: () => void;
  children: React.ReactNode;
}

export function SellerWizardLayout({
  steps,
  activeStep,
  onNavigateStep,
  onSaveAndContinueLater,
  children,
}: SellerWizardLayoutProps) {
  const currentStepIndex = Math.max(
    steps.findIndex((s) => s.name === activeStep),
    0,
  );
  // Steps behind the applicant, out of the steps there are to get through:
  // 0% on the first, 100% on the last. Counting the step they are on as done
  // made it go backwards (40% to 38%) when choosing materials added three
  // steps; counted this way, every step forward is a step up.
  const progressPercent =
    steps.length > 1 ? Math.round((currentStepIndex / (steps.length - 1)) * 100) : 100;

  return (
    <div className="w-full bg-slate-50 min-h-screen" data-testid="seller-wizard">
      <div className="bg-slate-900 text-slate-300 border-b border-slate-800 px-4 sm:px-6 lg:px-8 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-amber-400 dark:text-amber-300">Seller Centre</span>
            <span className="text-slate-600">/</span>
            <span className="font-bold text-white">Onboarding Wizard</span>
          </div>
          <div className="flex items-center gap-3 font-bold">
            <button
              type="button"
              onClick={onSaveAndContinueLater}
              className="min-h-11 text-slate-300 hover:text-white border border-slate-700 px-3 py-1 rounded-lg bg-slate-800"
            >
              Save &amp; Continue Later
            </button>
            <Link to="/seller" className="text-slate-400 dark:text-slate-300 hover:text-slate-200">
              Exit Wizard
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 items-start">
          <aside className="lg:col-span-1 bg-white rounded-2xl border border-slate-200 p-4 lg:p-5 lg:space-y-6 shadow-sm lg:sticky lg:top-24">
            <div className="lg:text-center space-y-2 lg:border-b border-slate-100 lg:pb-4">
              <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-900 mx-auto hidden lg:flex items-center justify-center text-xl font-black">
                <MarketplaceIcon name="file" className="h-6 w-6" />
              </div>
              <h3 className="hidden lg:block font-heading font-extrabold text-sm text-slate-900">
                Onboarding Progress
              </h3>
              <p className="text-xs text-slate-600 font-semibold">{progressPercent}% Completed</p>
              {/* The count comes from the steps this application has, so it is
                  never "Step 4 of 6" in a wizard with eight. */}
              <p className="text-[11px] text-slate-600 font-semibold">
                Step {currentStepIndex + 1} of {steps.length}
                <span className="lg:hidden">: {steps[currentStepIndex]?.label}</span>
              </p>
              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-amber-500 h-full transition-[width] duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {/* On a phone the list came before every step and pushed it off the
                screen. Each step has its own Back, and the bar above saves. */}
            <nav className="hidden lg:block space-y-1">
              {steps.map((st) => {
                const isActive = st.name === activeStep;
                const isCompleted = isStepDone(steps, st.name, activeStep);
                return (
                  <button
                    key={st.name}
                    type="button"
                    onClick={() => {
                      if (isCompleted || isActive) onNavigateStep(st.name);
                    }}
                    disabled={!isCompleted && !isActive}
                    className={`w-full min-h-11 p-2.5 rounded-xl text-xs font-bold flex items-center gap-3 transition-colors text-left ${
                      isActive
                        ? 'bg-amber-500 text-brand-ink font-black shadow-sm'
                        : isCompleted
                          ? 'bg-emerald-50 text-emerald-950 hover:bg-emerald-100 cursor-pointer'
                          : 'text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <MarketplaceIcon name={st.icon} className="h-4 w-4 shrink-0" />
                    <span className="flex-1 truncate">{st.label}</span>
                    {isCompleted && !isActive && (
                      <MarketplaceIcon name="check" className="h-4 w-4 text-emerald-600" />
                    )}
                  </button>
                );
              })}
              {steps.some((st) => st.name !== activeStep && !isStepDone(steps, st.name, activeStep)) && (
                <p className="pt-1 text-[11px] font-medium text-slate-600">A step opens once the ones before it are done.</p>
              )}
            </nav>

            <div className="hidden lg:block pt-4 border-t border-slate-100 text-center">
              <button
                type="button"
                onClick={onSaveAndContinueLater}
                className="w-full min-h-11 text-xs font-bold text-slate-600 hover:text-slate-900 border border-slate-300 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors"
              >
                Finish Later
              </button>
            </div>
          </aside>

          <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
