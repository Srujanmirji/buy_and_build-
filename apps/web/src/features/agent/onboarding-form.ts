import type {
  AgentApplicationType,
  SubmitAgentApplicationRequest,
} from '@buybuild/contracts/types';

/**
 * What the agent wizard holds while somebody fills it in.
 *
 * In memory only. The draft used to live in localStorage — Aadhaar and PAN
 * included — so it outlived the tab, and a shared computer kept the last
 * applicant's numbers. The server keeps the application and its scans; a
 * refresh costs retyping four fields, which is the better trade.
 */
export interface OnboardingForm {
  agentType: AgentApplicationType;
  fullName: string;
  displayName: string;
  primaryCity: string;
  agencyName: string;
  yearsOfExperience: string;
  aadhaarNumber: string;
  panNumber: string;
  informationAccurate: boolean;
  termsAgreed: boolean;
}

export const AGENCY_TYPES = new Set<AgentApplicationType>([
  'agency_owner',
  'agency_team_member',
  'developer_representative',
  'builder_representative',
]);

export function emptyOnboardingForm(fullName = ''): OnboardingForm {
  return {
    agentType: 'independent_agent',
    fullName,
    displayName: '',
    primaryCity: '',
    agencyName: '',
    yearsOfExperience: '',
    aadhaarNumber: '',
    panNumber: '',
    informationAccurate: false,
    termsAgreed: false,
  };
}

/** The same rules the server applies. Checked here so mistakes show at the field. */
export function aadhaarError(raw: string): string | undefined {
  const digits = raw.replace(/[\s-]/g, '');
  if (digits === '') return 'Enter your Aadhaar number.';
  if (!/^[2-9][0-9]{11}$/.test(digits)) return 'An Aadhaar number is 12 digits.';
  return undefined;
}

export function panError(raw: string): string | undefined {
  const pan = raw.trim().toUpperCase();
  if (pan === '') return 'Enter your PAN.';
  if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) return 'A PAN looks like ABCDE1234F.';
  return undefined;
}

export function detailsErrors(form: OnboardingForm): Partial<Record<keyof OnboardingForm, string>> {
  const errors: Partial<Record<keyof OnboardingForm, string>> = {};
  if (form.fullName.trim() === '') errors.fullName = 'Enter your full name as on your PAN card.';
  if (form.primaryCity.trim() === '') errors.primaryCity = 'Enter the city you work in.';
  if (form.yearsOfExperience !== '') {
    const years = Number(form.yearsOfExperience);
    if (!Number.isInteger(years) || years < 0 || years > 60) {
      errors.yearsOfExperience = 'Enter a whole number of years, 0 to 60.';
    }
  }
  return errors;
}

/** "2345 6789 0123" as the applicant types it. */
export function formatAadhaar(raw: string): string {
  return raw
    .replace(/\D/g, '')
    .slice(0, 12)
    .replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function toSubmitRequest(form: OnboardingForm): SubmitAgentApplicationRequest {
  const years = form.yearsOfExperience === '' ? undefined : Number(form.yearsOfExperience);

  return {
    agentType: form.agentType,
    details: {
      fullName: form.fullName.trim(),
      displayName: form.displayName.trim() || undefined,
      primaryCity: form.primaryCity.trim(),
      agencyName: AGENCY_TYPES.has(form.agentType) ? form.agencyName.trim() || undefined : undefined,
      yearsOfExperience: years,
    },
    identity: {
      aadhaarNumber: form.aadhaarNumber.replace(/\s/g, ''),
      panNumber: form.panNumber.trim().toUpperCase(),
    },
    declarations: {
      informationAccurate: form.informationAccurate,
      termsAgreed: form.termsAgreed,
    },
  };
}
