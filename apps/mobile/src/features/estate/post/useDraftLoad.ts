import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import { AccessibilityInfo, findNodeHandle, type Text } from 'react-native';
import { router } from 'expo-router';
import { categoryPatch } from '@buybuild/utils/listing-form/post-basics';
import { EMPTY_DRAFT, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { ownListingHref } from '../ownListingCard';
import { openingStep, type DraftStep, type WizardStep } from './draftFlow';
import type { EditBaseline } from './editFlow';
import { loadForEdit, loadSavedDraft } from './wizardData';

/** Said once as the draft opens, and shown under the step it opens on. */
export const RESUMED_NOTE = 'Carrying on with the draft saved to your account.';

export type Load =
  | { state: 'loading' }
  | { state: 'failed'; message: string }
  | {
      state: 'ready';
      openedAt: DraftStep;
      isResumed: boolean;
      isMissing: boolean;
      listingCode?: string;
    };

/**
 * What the screen reader is told as the form moves; the ref goes on the step's heading.
 * A new step moves it there, as the website moves focus; so does whatever else
 * swaps the page (`page`): a role that rearranges it, or step 6's rules.
 */
export function useStepVoice(load: Load, step: WizardStep, page: string) {
  const heading = useRef<Text>(null);

  useEffect(() => {
    const node = heading.current ? findNodeHandle(heading.current) : null;
    if (load.state === 'ready' && node !== null) AccessibilityInfo.setAccessibilityFocus(node);
  }, [step, load.state, page]);

  // The note is under the fields, out of sight on a long step, so it is also said.
  useEffect(() => {
    if (load.state === 'ready' && load.isResumed && !load.isMissing)
      AccessibilityInfo.announceForAccessibility(RESUMED_NOTE);
  }, [load]);

  return heading;
}

interface DraftLoadOptions {
  draftId?: string;
  editId?: string;
  startStep?: DraftStep;
  startKind?: OwnerListingDraft['category'];
  accountPhone?: string;
  /** Stable, as are the setters and the ref below: the load runs again only for another draft or a retry. */
  markSaved: (draft: OwnerListingDraft) => void;
  setDraft: Dispatch<SetStateAction<OwnerListingDraft>>;
  setStep: Dispatch<SetStateAction<WizardStep>>;
  setEditStatus: Dispatch<SetStateAction<string>>;
  baseline: RefObject<EditBaseline>;
}

/** Opens the form: the listing being edited, or the account's newest draft, read from the server (the same one the website carries on). */
export function useDraftLoad(options: DraftLoadOptions) {
  const {
    draftId,
    editId,
    startStep,
    startKind,
    accountPhone,
    markSaved,
    setDraft,
    setStep,
    setEditStatus,
    baseline,
  } = options;
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    if (editId) {
      loadForEdit(editId)
        .then((result) => {
          if (!isCurrent) return;
          if (result.kind === 'draft')
            return router.replace(ownListingHref(editId, 'draft', startStep));
          baseline.current = result.session.baseline;
          setDraft(result.session.draft);
          markSaved(result.session.draft);
          const openedAt = openingStep(result.session.draft, {
            wanted: startStep,
            isEditing: true,
          });
          setStep(openedAt);
          setEditStatus(result.status);
          setLoad({
            state: 'ready',
            openedAt,
            isResumed: false,
            isMissing: false,
            listingCode: result.listingCode,
          });
        })
        .catch((cause: unknown) => {
          if (isCurrent)
            setLoad({
              state: 'failed',
              message: cause instanceof Error ? cause.message : 'Could not open this listing.',
            });
        });
      return () => {
        isCurrent = false;
      };
    }
    loadSavedDraft(draftId)
      .then(({ saved, isMissing }) => {
        if (!isCurrent) return;
        const fresh = startKind
          ? { ...EMPTY_DRAFT, ...categoryPatch(EMPTY_DRAFT, startKind) }
          : EMPTY_DRAFT;
        setDraft(saved ?? fresh);
        markSaved(saved ?? fresh);
        const openedAt = saved
          ? openingStep(saved, { wanted: startStep, isEditing: false, accountPhone })
          : 'basics';
        setStep(openedAt);
        setLoad({ state: 'ready', openedAt, isResumed: saved !== null, isMissing });
      })
      .catch((cause: unknown) => {
        if (isCurrent)
          setLoad({
            state: 'failed',
            message: cause instanceof Error ? cause.message : 'Could not load your saved listing.',
          });
      });
    return () => {
      isCurrent = false;
    };
  }, [
    attempt,
    draftId,
    editId,
    startStep,
    startKind,
    accountPhone,
    markSaved,
    setDraft,
    setStep,
    setEditStatus,
    baseline,
  ]);

  const retry = () => {
    setLoad({ state: 'loading' });
    setAttempt((count) => count + 1);
  };

  return { load, retry };
}
