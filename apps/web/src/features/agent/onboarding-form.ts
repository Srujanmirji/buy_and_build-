import type {
  AgentApplicationStatus,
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
  /** Optional; sent only with its state. */
  reraNumber: string;
  reraState: string;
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
    reraNumber: '',
    reraState: '',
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

/** As the server stores it: trimmed, upper-cased, letters, digits, / and - only. */
const RERA_NUMBER = /^[A-Z0-9/-]{1,60}$/;
const MAX_RERA_STATE = 60;
// The server refuses these in a state name; a tab survives a paste into an input.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

/** An application coming back (sent back for more information, say) with what the server kept. */
export function resumeForm(current: OnboardingForm, found: AgentApplicationStatus): OnboardingForm {
  return {
    ...current,
    agentType: found.agentType,
    reraNumber: found.reraNumber ?? '',
    reraState: found.reraState ?? '',
  };
}

/** The server's rules for an agent's RERA registration, or undefined when it is fine. */
export function reraErrors(number: string, state: string): { reraNumber?: string; reraState?: string } {
  const value = number.trim().toUpperCase();
  const place = state.trim();
  if (value === '' && place === '') return {};
  if (value === '') return { reraNumber: 'Enter the RERA number too, or clear the state.' };
  if (!RERA_NUMBER.test(value)) {
    return { reraNumber: 'Use letters, digits, / and - only, up to 60 characters, as on the certificate.' };
  }
  if (place === '') return { reraState: 'Enter the state whose RERA register lists your number.' };
  if (place.length > MAX_RERA_STATE || CONTROL_CHARACTERS.test(place)) {
    return { reraState: `Enter the state name in up to ${MAX_RERA_STATE} characters.` };
  }
  return {};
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
  return { ...errors, ...reraErrors(form.reraNumber, form.reraState) };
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
  const reraNumber = form.reraNumber.trim().toUpperCase();
  const reraState = form.reraState.trim();

  return {
    agentType: form.agentType,
    // Both empty clears it on the server, so a number stored earlier can be removed.
    rera:
      reraNumber && reraState
        ? { number: reraNumber, state: reraState }
        : !reraNumber && !reraState
          ? { number: '', state: '' }
          : undefined,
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
