import {
  useCallback,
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
import { draftWhat } from './draftCard';
import { asksWhichDraft, openingStep, type DraftStep, type WizardStep } from './draftFlow';
import type { EditBaseline } from './editFlow';
import { loadForEdit, loadSavedDraft } from './wizardData';

/** Said once as the draft opens, and shown under the step it opens on. */
export const RESUMED_NOTE = 'Carrying on with the draft saved to your account.';

/** The draft that was tapped is no longer one. */
export const GONE_NOTE = 'That draft was already posted or removed.';
export const CHOICE_TITLE = 'Continue where you left off?';

/** Names the draft, so it is clear which one "Continue it" opens. */
export function choiceMessage(saved: OwnerListingDraft, isMissing: boolean): string {
  const gone = isMissing ? `${GONE_NOTE} ` : '';
  const name = [draftWhat(saved), saved.locality.trim()].filter(Boolean).join(', ');
  return `${gone}You started “${name}” and did not post it yet. If you start a new one, it stays in My listings.`;
}

export type Load =
  | { state: 'loading' }
  | { state: 'failed'; message: string }
  /** An unfinished draft nobody asked for by name: carry it on, or start another? */
  | { state: 'choice'; saved: OwnerListingDraft; isMissing: boolean }
  | {
      state: 'ready';
      openedAt: DraftStep;
      isResumed: boolean;
      isMissing: boolean;
      /** The very draft that was tapped, or just made by Post again, is the one open. */
      isAsked: boolean;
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
    if (load.state === 'ready' && load.isResumed)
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

/**
 * Opens the form: the listing being edited, the draft asked for, or a new one. An unfinished draft
 * nobody asked for is offered first, as on the website; it is read from the server, so it is the same one there.
 */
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

  const open = useCallback(
    (saved: OwnerListingDraft | null, isMissing: boolean) => {
      const fresh = startKind
        ? { ...EMPTY_DRAFT, ...categoryPatch(EMPTY_DRAFT, startKind) }
        : EMPTY_DRAFT;
      setDraft(saved ?? fresh);
      markSaved(saved ?? fresh);
      const openedAt = saved
        ? openingStep(saved, { wanted: startStep, isEditing: false, accountPhone })
        : 'basics';
      setStep(openedAt);
      setLoad({
        state: 'ready',
        openedAt,
        isResumed: saved !== null,
        isMissing,
        isAsked: Boolean(draftId) && saved?.serverId === draftId,
      });
    },
    [draftId, startKind, startStep, accountPhone, markSaved, setDraft, setStep],
  );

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
            isAsked: false,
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
        if (!saved || !asksWhichDraft(saved, draftId)) return open(saved, isMissing);
        setLoad({ state: 'choice', saved, isMissing });
        AccessibilityInfo.announceForAccessibility(
          `${CHOICE_TITLE} ${choiceMessage(saved, isMissing)}`,
        );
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
    open,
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

  /** The saved draft stays on the account, in My listings. */
  const startNew = () => open(null, false);
  const carryOn = () => {
    if (load.state === 'choice') open(load.saved, false);
  };

  return { load, retry, startNew, carryOn };
}
