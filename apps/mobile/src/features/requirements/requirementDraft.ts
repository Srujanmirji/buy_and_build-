import * as SecureStore from 'expo-secure-store';
import { createDraftStore } from '@/lib/draftStore';
import { isWholeDraft, type RequirementDraft } from './requirementForm';

/** A new requirement as typed, kept on this phone until it is sent. */
export const requirementDraft = createDraftStore<RequirementDraft>(
  SecureStore,
  'requirement_draft',
  isWholeDraft,
);
