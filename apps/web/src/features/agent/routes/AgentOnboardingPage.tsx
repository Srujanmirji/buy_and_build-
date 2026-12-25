import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';
import type { AgentApplicationStatus } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { fetchMyAgentApplication, startAgentApplication } from '../agent.api';
import { AgentOnboardingLayout, ONBOARDING_STEPS } from '../components/layout/AgentOnboardingLayout';
import { AgentTypeStep } from '../components/steps/AgentTypeStep';
import { DetailsStep } from '../components/steps/DetailsStep';
import { IdentityStep } from '../components/steps/IdentityStep';
import { ReviewStep } from '../components/steps/ReviewStep';
import { emptyOnboardingForm, type OnboardingForm, resumeForm } from '../onboarding-form';
import { useSession } from '../../../shared/stores/session.store';
import { KeepOnRefusal } from '../../../shared/components/KeepOnRefusal';

/** Past these, there is nothing left to fill in — the status page says what happens next. */
const FINISHED = new Set(['submitted', 'identity_review', 'professional_review', 'approved']);

const stepIndex = (id: string) => ONBOARDING_STEPS.findIndex((step) => step.id === id);

/**
 * Applying to be an agent, in four steps.
 *
 * Was nine, filled in from a fixture: every new applicant started as "Rajesh
 * Kumar Sharma" with his address, his photo and three documents marked
 * uploaded, and submitting saved to localStorage and nowhere else. Now the
 * application lives on the server from the first step, the scans are real,
 * and an admin decides — approval is what makes somebody an agent who is paid.
 */
export function AgentOnboardingPage() {
  const location = useLocation();
  const login = <Navigate to={`/agent/login?redirect=${encodeURIComponent(location.pathname)}`} replace />;

  return (
    <KeepOnRefusal signedOut={login} isOneForm>
      <OnboardingSteps />
    </KeepOnRefusal>
  );
}

function OnboardingSteps() {
  const params = useParams();
  const navigate = useNavigate();
  const session = useSession();

  const [application, setApplication] = useState<AgentApplicationStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [stepError, setStepError] = useState('');
  const [isStarting, setIsStarting] = useState(false);
  const [form, setForm] = useState<OnboardingForm>(() => emptyOnboardingForm(session?.user.name ?? ''));
  const [furthest, setFurthest] = useState(0);

  const requestedStep = params.stepId ?? 'agent-type';
  const requestedIndex = stepIndex(requestedStep);

  useEffect(() => {
    document.title = 'Become an agent — Buy N Build Agent Centre';
  }, []);

  // A new step starts at its heading, not wherever the last one was scrolled to.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [requestedStep]);

  useEffect(() => {
    if (!session) return;

    let isCurrent = true;
    fetchMyAgentApplication()
      .then((found) => {
        if (!isCurrent) return;
        setApplication(found);
        if (found) {
          setForm((current) => resumeForm(current, found));
          setFurthest((current) => Math.max(current, 1));
        }
      })
      .catch((cause: unknown) => {
        if (isCurrent) setLoadError(cause instanceof Error ? cause.message : 'Could not load your application.');
      })
      .finally(() => isCurrent && setIsLoading(false));

    return () => {
      isCurrent = false;
    };
  }, [session]);

  if (!session) return null;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <p role="status" className="flex items-center gap-3 text-sm font-bold text-slate-600">
          <span className="w-5 h-5 border-2 border-amber-500 border-t-transparent rounded-full motion-safe:animate-spin" />
          Loading your application…
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 shadow-xl space-y-4 text-center">
          <h1 className="font-heading font-black text-xl text-slate-900">We could not load your application</h1>
          <p role="alert" className="text-xs text-slate-600 font-medium">{loadError}</p>
          <Button variant="outline" size="sm" onClick={() => window.location.reload()} className="min-h-[44px]">
            Try again
          </Button>
        </div>
      </div>
    );
  }

  if (application && FINISHED.has(application.status)) {
    return <Navigate to="/agent/application-status" replace />;
  }

  // Unknown step, or one further than the applicant has got: back to where they are.
  if (requestedIndex === -1 || requestedIndex > furthest) {
    return <Navigate to={`/agent/onboarding/${ONBOARDING_STEPS[furthest]!.id}`} replace />;
  }

  const goTo = (stepId: string) => {
    setStepError('');
    setFurthest((current) => Math.max(current, stepIndex(stepId)));
    navigate(`/agent/onboarding/${stepId}`);
  };

  const update = (patch: Partial<OnboardingForm>) => setForm((current) => ({ ...current, ...patch }));

  return (
    <AgentOnboardingLayout
      currentStepId={requestedStep}
      furthestStepIndex={furthest}
      referenceNumber={application?.referenceNumber ?? null}
      onNavigateStep={goTo}
    >
      {stepError && (
        <p role="alert" className="mb-6 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-xl">
          {stepError}
        </p>
      )}

      {application?.status === 'more_info_required' && application.reviewerFeedback && (
        <div className="mb-6 p-4 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950">
          <p className="font-black">Our team asked for more:</p>
          <p className="mt-1 font-medium">{application.reviewerFeedback}</p>
        </div>
      )}

      {requestedStep === 'agent-type' && (
        <AgentTypeStep
          initialType={form.agentType}
          isSubmitting={isStarting}
          onNext={async (agentType) => {
            setIsStarting(true);
            setStepError('');
            try {
              setApplication(await startAgentApplication(agentType));
              update({ agentType });
              goTo('details');
            } catch (cause: unknown) {
              setStepError(cause instanceof Error ? cause.message : 'Could not start your application.');
            } finally {
              setIsStarting(false);
            }
          }}
        />
      )}

      {requestedStep === 'details' && (
        <DetailsStep form={form} onChange={update} onBack={() => goTo('agent-type')} onNext={() => goTo('identity')} />
      )}

      {requestedStep === 'identity' && (
        <IdentityStep form={form} onChange={update} onBack={() => goTo('details')} onNext={() => goTo('review')} />
      )}

      {requestedStep === 'review' && (
        <ReviewStep
          form={form}
          onChange={update}
          onEditStep={goTo}
          onSubmitted={() => navigate('/agent/application-submitted', { replace: true })}
        />
      )}
    </AgentOnboardingLayout>
  );
}

// Route module: the framework renders the default export for this path.
export default AgentOnboardingPage;
