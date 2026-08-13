import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '@buybuild/ui/Button';
import type { AgentApplication } from '../../types';

export interface StepDefinition {
  id: string;
  stepNumber: number;
  title: string;
  shortTitle: string;
  guidance: string;
  isConditional?: boolean;
  isVisible?: boolean;
}

interface AgentOnboardingLayoutProps {
  currentStepId: string;
  application: AgentApplication;
  onNavigateStep: (stepId: string) => void;
  onSaveDraft: () => void;
  onExit: () => void;
  children: React.ReactNode;
}

export const AgentOnboardingLayout: React.FC<AgentOnboardingLayoutProps> = ({
  currentStepId,
  application,
  onNavigateStep,
  onSaveDraft,
  onExit,
  children,
}) => {
  const navigate = useNavigate();
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [isSavedNoticeOpen, setIsSavedNoticeOpen] = useState(false);

  // Define All Steps
  const showReraAgencyStep =
    application.agentType === 'agency_owner' ||
    application.agentType === 'agency_team_member' ||
    application.agentType === 'developer_representative' ||
    application.agentType === 'builder_representative' ||
    application.reraAgency?.hasReraRegistration;

  const STEPS: StepDefinition[] = [
    {
      id: 'agent-type',
      stepNumber: 1,
      title: 'Agent Type Selection',
      shortTitle: 'Agent Type',
      guidance: 'Choose the profile category that matches your real estate business structure.',
      isVisible: true,
    },
    {
      id: 'account',
      stepNumber: 2,
      title: 'Account Information',
      shortTitle: 'Account',
      guidance: 'Verify your primary contact phone number, email address, and preferred language.',
      isVisible: true,
    },
    {
      id: 'personal',
      stepNumber: 3,
      title: 'Personal Information',
      shortTitle: 'Personal Info',
      guidance: 'Provide your private verification details including residential address and DOB.',
      isVisible: true,
    },
    {
      id: 'identity',
      stepNumber: 4,
      title: 'Identity Verification (KYC)',
      shortTitle: 'Identity (KYC)',
      guidance:
        'Upload Aadhaar and PAN documents for verification. Masked values are kept strictly private.',
      isVisible: true,
    },
    {
      id: 'professional',
      stepNumber: 5,
      title: 'Professional Details',
      shortTitle: 'Professional',
      guidance: 'Define your experience, property specializations, and operating localities.',
      isVisible: true,
    },
    {
      id: 'rera-agency',
      stepNumber: 6,
      title: 'RERA & Agency Details',
      shortTitle: 'RERA / Agency',
      guidance:
        'Provide your state RERA registration certificate and agency details if applicable.',
      isConditional: true,
      isVisible: showReraAgencyStep,
    },
    {
      id: 'public-profile',
      stepNumber: 7,
      title: 'Public Profile Setup',
      shortTitle: 'Public Profile',
      guidance: 'Preview how your agent profile will appear to home buyers and property seekers.',
      isVisible: true,
    },
    {
      id: 'contact-preferences',
      stepNumber: 8,
      title: 'Contact Preferences',
      shortTitle: 'Contact Settings',
      guidance:
        'Configure customer contact options. Properties are contact-gated based on membership.',
      isVisible: true,
    },
    {
      id: 'review',
      stepNumber: 9,
      title: 'Review & Submit Application',
      shortTitle: 'Review & Submit',
      guidance:
        'Confirm all details, sign declarations, and submit your agent application for review.',
      isVisible: true,
    },
  ];

  const visibleSteps = STEPS.filter((s) => s.isVisible !== false);
  const currentStep = visibleSteps.find((s) => s.id === currentStepId) || visibleSteps[0];
  const currentIndex = visibleSteps.findIndex((s) => s.id === currentStepId);

  const handleTriggerSave = () => {
    onSaveDraft();
    setIsSavedNoticeOpen(true);
    setTimeout(() => setIsSavedNoticeOpen(false), 3000);
  };

  return (
    <div className="bg-slate-50 min-h-screen pb-24 md:pb-12" data-testid="agent-onboarding-shell">
      {/* Header Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              to="/agent"
              className="flex items-center gap-2 font-heading font-extrabold text-slate-900 text-base"
            >
              <span>Buy N Build</span>
              <span className="bg-amber-500 text-slate-950 text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
                AGENT CENTRE
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleTriggerSave}
              className="text-xs font-bold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition-colors cursor-pointer hidden sm:block"
            >
              💾 Save Draft
            </button>
            <button
              type="button"
              onClick={() => setShowExitConfirm(true)}
              className="text-xs font-bold text-rose-600 hover:text-rose-800 cursor-pointer min-h-[44px] flex items-center"
            >
              Exit Application
            </button>
          </div>
        </div>
      </header>

      {/* Draft Saved Notification Toast */}
      {isSavedNoticeOpen && (
        <div className="max-w-7xl mx-auto px-4 mt-4">
          <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs font-bold rounded-xl flex items-center justify-between shadow-xs">
            <span className="flex items-center gap-2">
              <span>✓</span> Progress saved to LocalStorage! You can safely close or refresh your
              browser.
            </span>
            <button
              type="button"
              onClick={() => setIsSavedNoticeOpen(false)}
              className="text-emerald-800 hover:text-emerald-950 font-black cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Mobile Compact Progress Header */}
      <div className="md:hidden bg-white border-b border-slate-200 px-4 py-3 sticky top-16 z-20 shadow-2xs">
        <div className="flex items-center justify-between text-xs font-bold text-slate-800 mb-1.5">
          <span>
            Step {currentIndex + 1} of {visibleSteps.length}: {currentStep.shortTitle}
          </span>
          <span className="text-amber-700 font-extrabold">
            {Math.round(((currentIndex + 1) / visibleSteps.length) * 100)}%
          </span>
        </div>
        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-amber-500 transition-all duration-300 rounded-full"
            style={{ width: `${((currentIndex + 1) / visibleSteps.length) * 100}%` }}
          />
        </div>
      </div>

      {/* Main Grid Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Progress Sidebar (Desktop) */}
        <aside className="hidden lg:block lg:col-span-3 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="font-heading font-black text-sm text-slate-900">Onboarding Steps</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Reference ID: {application.referenceNumber}
              </p>
            </div>

            <nav className="space-y-1">
              {visibleSteps.map((step, idx) => {
                const isActive = step.id === currentStepId;
                const isCompleted = idx < currentIndex;

                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => onNavigateStep(step.id)}
                    className={`w-full text-left p-2.5 rounded-xl text-xs font-bold flex items-center gap-3 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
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
                      {isCompleted ? '✓' : step.stepNumber}
                    </span>
                    <span className="truncate">{step.shortTitle}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Guidance Card */}
          <div className="bg-gradient-to-br from-emerald-900 to-slate-900 text-white rounded-2xl p-5 shadow-sm space-y-2 border border-emerald-950">
            <div className="flex items-center gap-2">
              <span className="text-amber-400 font-bold">💡 Guidance</span>
            </div>
            <h4 className="font-bold text-xs font-heading text-emerald-200">{currentStep.title}</h4>
            <p className="text-[11px] text-emerald-100/80 leading-relaxed font-medium">
              {currentStep.guidance}
            </p>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="lg:col-span-9 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm">
            {children}
          </div>
        </main>
      </div>

      {/* Unsaved Changes Confirmation Modal */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 border border-slate-200 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center text-2xl font-bold">
              ⚠️
            </div>
            <div className="space-y-1">
              <h3 className="font-heading font-black text-lg text-slate-900">
                Exit Agent Onboarding?
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed font-medium">
                Your application progress is automatically saved as a draft. You can resume anytime
                from your Seller Centre or Agent Login.
              </p>
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowExitConfirm(false)}
                className="text-xs font-bold"
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  onExit();
                  navigate('/agent');
                }}
                className="text-xs font-black bg-rose-600 hover:bg-rose-700 text-white"
              >
                Exit to Agent Centre
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
