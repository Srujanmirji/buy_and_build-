import React from 'react';
import { Link } from 'react-router';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';

export interface StepDefinition {
  id: string;
  title: string;
  shortTitle: string;
  guidance: string;
}

export const ONBOARDING_STEPS: StepDefinition[] = [
  {
    id: 'agent-type',
    title: 'Agent type',
    shortTitle: 'Agent type',
    guidance: 'Choose the kind of agent you are. It decides what our team checks.',
  },
  {
    id: 'details',
    title: 'Your details',
    shortTitle: 'Details',
    guidance: 'Your name as on your PAN card, and the city you work in.',
  },
  {
    id: 'identity',
    title: 'Identity (KYC)',
    shortTitle: 'Identity',
    guidance:
      'Your Aadhaar and PAN numbers, and a scan of your PAN card. Only the last 4 Aadhaar digits are stored, and only our verification team can open the scan.',
  },
  {
    id: 'review',
    title: 'Review & submit',
    shortTitle: 'Submit',
    guidance: 'Check your details and send them for verification.',
  },
];

interface AgentOnboardingLayoutProps {
  currentStepId: string;
  /** Steps the applicant may jump back to — never ahead of what they have done. */
  furthestStepIndex: number;
  referenceNumber: string | null;
  onNavigateStep: (stepId: string) => void;
  children: React.ReactNode;
}

export function AgentOnboardingLayout({
  currentStepId,
  furthestStepIndex,
  referenceNumber,
  onNavigateStep,
  children,
}: AgentOnboardingLayoutProps) {
  const currentIndex = Math.max(
    0,
    ONBOARDING_STEPS.findIndex((s) => s.id === currentStepId),
  );
  const currentStep = ONBOARDING_STEPS[currentIndex]!;
  const progress = ((currentIndex + 1) / ONBOARDING_STEPS.length) * 100;

  return (
    <div className="bg-slate-50 min-h-screen pb-24 md:pb-12" data-testid="agent-onboarding-shell">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link
            to="/agent"
            className="flex items-center gap-2 font-heading font-extrabold text-slate-900 text-base"
          >
            <span>Buy N Build</span>
            <span className="bg-amber-500 text-brand-ink text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
              AGENT CENTRE
            </span>
          </Link>
          <Link
            to="/agent"
            className="text-xs font-bold text-slate-600 hover:text-slate-900 min-h-[44px] flex items-center"
          >
            Exit application
          </Link>
        </div>
      </header>

      <div className="md:hidden bg-white border-b border-slate-200 px-4 py-3 sticky top-16 z-20 shadow-sm">
        <div className="flex items-center justify-between text-xs font-bold text-slate-800 mb-1.5">
          <span>
            Step {currentIndex + 1} of {ONBOARDING_STEPS.length}: {currentStep.shortTitle}
          </span>
        </div>
        <div
          className="w-full h-2 bg-slate-100 rounded-full overflow-hidden"
          role="progressbar"
          aria-valuenow={currentIndex + 1}
          aria-valuemin={1}
          aria-valuemax={ONBOARDING_STEPS.length}
          aria-label="Application progress"
        >
          <div
            className="h-full bg-amber-500 motion-safe:transition-[width] duration-300 rounded-full"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="hidden lg:block lg:col-span-3 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="font-heading font-black text-sm text-slate-900">Your application</h2>
              {referenceNumber && (
                <p className="text-[11px] text-slate-500 mt-0.5 font-mono">{referenceNumber}</p>
              )}
            </div>

            <nav aria-label="Application steps" className="space-y-1">
              {ONBOARDING_STEPS.map((step, idx) => {
                const isActive = idx === currentIndex;
                const isCompleted = idx < currentIndex;
                const isReachable = idx <= furthestStepIndex;

                return (
                  <button
                    key={step.id}
                    type="button"
                    disabled={!isReachable}
                    aria-current={isActive ? 'step' : undefined}
                    onClick={() => onNavigateStep(step.id)}
                    className={`w-full min-h-[44px] text-left p-2.5 rounded-xl text-xs font-bold flex items-center gap-3 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                      isActive
                        ? 'bg-amber-500 text-brand-ink font-black shadow-sm'
                        : isCompleted
                          ? 'bg-emerald-50/60 text-emerald-900 hover:bg-emerald-100/60'
                          : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${
                        isActive
                          ? 'bg-slate-950 text-white'
                          : isCompleted
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {isCompleted ? <MarketplaceIcon name="check" className="h-3.5 w-3.5" /> : idx + 1}
                    </span>
                    <span className="truncate">{step.shortTitle}</span>
                  </button>
                );
              })}
              {furthestStepIndex < ONBOARDING_STEPS.length - 1 && (
                <p className="pt-1 text-[11px] font-medium text-slate-600">A step opens once the ones before it are done.</p>
              )}
            </nav>
          </div>

          <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-sm space-y-2">
            <p className="text-amber-400 dark:text-amber-300 text-xs font-bold">
              <MarketplaceIcon name="bulb" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
              {currentStep.title}
            </p>
            <p className="text-[11px] text-slate-200 leading-relaxed font-medium">
              {currentStep.guidance}
            </p>
          </div>
        </aside>

        <div className="lg:col-span-9">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
