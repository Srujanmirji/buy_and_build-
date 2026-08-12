import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router';
import { AgentService } from '../agentService';
import type { AgentApplication } from '../types';
import { AgentOnboardingLayout } from '../components/layout/AgentOnboardingLayout';
import { AgentTypeStep } from '../components/steps/AgentTypeStep';
import { AccountStep } from '../components/steps/AccountStep';
import { PersonalStep } from '../components/steps/PersonalStep';
import { IdentityStep } from '../components/steps/IdentityStep';
import { ProfessionalStep } from '../components/steps/ProfessionalStep';
import { ReraAgencyStep } from '../components/steps/ReraAgencyStep';
import { PublicProfileStep } from '../components/steps/PublicProfileStep';
import { ContactPreferencesStep } from '../components/steps/ContactPreferencesStep';
import { ReviewStep } from '../components/steps/ReviewStep';

export function AgentOnboardingPage() {
  const params = useParams();
  const navigate = useNavigate();
  const activeStepId = params.stepId || 'agent-type';

  const [application, setApplication] = useState<AgentApplication>(() =>
    AgentService.loadApplication(),
  );

  useEffect(() => {
    document.title = 'Agent Onboarding — Buy N Build Agent Centre';
  }, []);

  const handleNavigateStep = (stepId: string) => {
    navigate(`/agent/onboarding/${stepId}`);
  };

  const handleSaveDraft = async () => {
    const updated = await AgentService.saveDraft(application);
    setApplication(updated);
  };

  const nextStepMap: Record<string, string> = {
    'agent-type': 'account',
    account: 'personal',
    personal: 'identity',
    identity: 'professional',
    professional:
      application.agentType === 'agency_owner' ||
      application.agentType === 'agency_team_member' ||
      application.agentType === 'developer_representative' ||
      application.agentType === 'builder_representative' ||
      application.reraAgency?.hasReraRegistration
        ? 'rera-agency'
        : 'public-profile',
    'rera-agency': 'public-profile',
    'public-profile': 'contact-preferences',
    'contact-preferences': 'review',
  };

  const prevStepMap: Record<string, string> = {
    account: 'agent-type',
    personal: 'account',
    identity: 'personal',
    professional: 'identity',
    'rera-agency': 'professional',
    'public-profile':
      application.agentType === 'agency_owner' ||
      application.agentType === 'agency_team_member' ||
      application.agentType === 'developer_representative' ||
      application.agentType === 'builder_representative' ||
      application.reraAgency?.hasReraRegistration
        ? 'rera-agency'
        : 'professional',
    'contact-preferences': 'public-profile',
    review: 'contact-preferences',
  };

  return (
    <AgentOnboardingLayout
      currentStepId={activeStepId}
      application={application}
      onNavigateStep={handleNavigateStep}
      onSaveDraft={handleSaveDraft}
      onExit={() => navigate('/agent')}
    >
      {/* Step 1: Agent Type */}
      {activeStepId === 'agent-type' && (
        <AgentTypeStep
          initialType={application.agentType}
          onNext={async (type) => {
            const updated = await AgentService.updateSection('agentType', type);
            setApplication(updated);
            handleNavigateStep(nextStepMap['agent-type']);
          }}
          onSaveDraft={handleSaveDraft}
        />
      )}

      {/* Step 2: Account Information */}
      {activeStepId === 'account' && (
        <AccountStep
          initialData={application.account}
          onNext={async (accountData) => {
            const updated = await AgentService.updateSection('account', accountData);
            setApplication(updated);
            handleNavigateStep(nextStepMap['account']);
          }}
          onBack={() => handleNavigateStep(prevStepMap['account'])}
          onSaveDraft={handleSaveDraft}
        />
      )}

      {/* Step 3: Personal Information */}
      {activeStepId === 'personal' && (
        <PersonalStep
          initialData={application.personal}
          onNext={async (personalData) => {
            const updated = await AgentService.updateSection('personal', personalData);
            setApplication(updated);
            handleNavigateStep(nextStepMap['personal']);
          }}
          onBack={() => handleNavigateStep(prevStepMap['personal'])}
          onSaveDraft={handleSaveDraft}
        />
      )}

      {/* Step 4: Identity Verification (KYC) */}
      {activeStepId === 'identity' && (
        <IdentityStep
          initialData={application.identity}
          onNext={async (identityData) => {
            const updated = await AgentService.updateSection('identity', identityData);
            setApplication(updated);
            handleNavigateStep(nextStepMap['identity']);
          }}
          onBack={() => handleNavigateStep(prevStepMap['identity'])}
          onSaveDraft={handleSaveDraft}
        />
      )}

      {/* Step 5: Professional Details */}
      {activeStepId === 'professional' && (
        <ProfessionalStep
          initialData={application.professional}
          onNext={async (profData) => {
            const updated = await AgentService.updateSection('professional', profData);
            setApplication(updated);
            handleNavigateStep(nextStepMap['professional']);
          }}
          onBack={() => handleNavigateStep(prevStepMap['professional'])}
          onSaveDraft={handleSaveDraft}
        />
      )}

      {/* Step 6: RERA & Agency Details */}
      {activeStepId === 'rera-agency' && (
        <ReraAgencyStep
          agentType={application.agentType}
          initialData={application.reraAgency}
          onNext={async (reraData) => {
            const updated = await AgentService.updateSection('reraAgency', reraData);
            setApplication(updated);
            handleNavigateStep(nextStepMap['rera-agency']);
          }}
          onBack={() => handleNavigateStep(prevStepMap['rera-agency'])}
          onSaveDraft={handleSaveDraft}
        />
      )}

      {/* Step 7: Public Profile Setup */}
      {activeStepId === 'public-profile' && (
        <PublicProfileStep
          initialData={application.publicProfile}
          onNext={async (profileData) => {
            const updated = await AgentService.updateSection('publicProfile', profileData);
            setApplication(updated);
            handleNavigateStep(nextStepMap['public-profile']);
          }}
          onBack={() => handleNavigateStep(prevStepMap['public-profile'])}
          onSaveDraft={handleSaveDraft}
        />
      )}

      {/* Step 8: Contact Preferences */}
      {activeStepId === 'contact-preferences' && (
        <ContactPreferencesStep
          initialData={application.contactPreferences}
          onNext={async (prefData) => {
            const updated = await AgentService.updateSection('contactPreferences', prefData);
            setApplication(updated);
            handleNavigateStep(nextStepMap['contact-preferences']);
          }}
          onBack={() => handleNavigateStep(prevStepMap['contact-preferences'])}
          onSaveDraft={handleSaveDraft}
        />
      )}

      {/* Step 9: Review & Submit */}
      {activeStepId === 'review' && (
        <ReviewStep
          application={application}
          onEditStep={handleNavigateStep}
          onSubmitSuccess={() => navigate('/agent/application-submitted')}
          onBack={() => handleNavigateStep(prevStepMap['review'])}
          onSaveDraft={handleSaveDraft}
        />
      )}
    </AgentOnboardingLayout>
  );
}
