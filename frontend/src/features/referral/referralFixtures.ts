import type { ReferralAgent, ReferralSettings } from './types';

/** Matches DEFAULT_MOCK_AGENT_APPLICATION so the signed-in demo agent owns a code. */
export const DEMO_AGENT_CODE = 'BNB-RAJ-8412';

export const DEFAULT_REFERRAL_SETTINGS: ReferralSettings = {
  // Placeholder pending the client's number — 2,000 points = ₹2,000.
  withdrawalThresholdPoints: 2000,
  isRedemptionPausedGlobally: false,
};

export const DEFAULT_REFERRAL_AGENTS: ReferralAgent[] = [
  {
    code: DEMO_AGENT_CODE,
    agentName: 'Rajesh Kumar Sharma',
    isApproved: true,
    isRemoved: false,
    isRedemptionBlocked: false,
  },
  {
    code: 'BNB-PRI-2290',
    agentName: 'Priya Deshmukh',
    isApproved: true,
    isRemoved: false,
    isRedemptionBlocked: true,
  },
  {
    code: 'BNB-ANI-5531',
    agentName: 'Anil Verma',
    isApproved: false,
    isRemoved: false,
    isRedemptionBlocked: false,
  },
  {
    code: 'BNB-SUN-7104',
    agentName: 'Sunita Rao',
    isApproved: true,
    isRemoved: true,
    isRedemptionBlocked: false,
  },
];
