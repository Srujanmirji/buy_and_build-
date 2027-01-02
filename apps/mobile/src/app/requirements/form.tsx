import { useCallback, useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { BlockedPage } from '@/features/account/BlockedPage';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { GonePanel } from '@/features/requirements/GonePanel';
import { LimitPanel } from '@/features/requirements/LimitPanel';
import { PostedPanel } from '@/features/requirements/PostedPanel';
import { RemovedPanel } from '@/features/requirements/RemovedPanel';
import { RequirementFormView } from '@/features/requirements/RequirementFormView';
import { FORM_TITLE, RequirementsPage } from '@/features/requirements/RequirementsPage';
import { requirementDraft } from '@/features/requirements/requirementDraft';
import {
  EMPTY_REQUIREMENT_DRAFT,
  fromRequirement,
  toPatch,
  toRequest,
  type RequirementDraft,
} from '@/features/requirements/requirementForm';
import { canOpenAnother } from '@/features/requirements/requirementState';
import {
  describeFailure,
  useMyRequirements,
  usePostRequirement,
  useUpdateRequirement,
} from '@/features/requirements/useRequirements';
import { useStartCity } from '@/features/requirements/useStartCity';
import { useSession } from '@/lib/sessionContext';
import { pageEdge } from '@/lib/theme';

/** The switch is drawn on Buy, so that is what a new one starts as. */
const NEW_DRAFT: RequirementDraft = { ...EMPTY_REQUIREMENT_DRAFT, intent: 'buy' };

/**
 * Post what you are looking for, or (with `?id=`) change a requirement. A thin
 * screen: the rules are in requirementForm.ts and requirementState.ts.
 */
export default function RequirementFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { user } = useSession();
  const mine = useMyRequirements(user?.id ?? null);
  const post = usePostRequirement();
  const update = useUpdateRequirement();
  const block = useAccountBlock();
  const [failure, setFailure] = useState('');
  const [posted, setPosted] = useState<MyBuyerRequirement | null>(null);
  const [isChanged, setChanged] = useState(false);
  const [formKey, setFormKey] = useState(0);
  // Not from `submit`: the form must first draw without its leave question, or it would hold this Back.
  useEffect(() => {
    if (isChanged) router.back();
  }, [isChanged]);
  const userId = user?.id;
  // The blank form, city included, so that a city filled in for the buyer is not "unsaved".
  const found = useStartCity(userId ?? null);
  const [city, setCity] = useState(found);
  if (city === undefined && found !== undefined) setCity(found);
  const blank = { ...NEW_DRAFT, city: city ?? '' };
  // Undefined until the phone has said what it kept, null when nothing: the form takes its starting
  // answers once. One already open with nobody signed in stays: a later swap would drop what was typed.
  const [kept, setKept] = useState<RequirementDraft | null | undefined>(id || userId === undefined ? null : undefined);
  useEffect(() => {
    if (id || userId === undefined) return;
    let isOpen = true;
    void requirementDraft
      .read(userId)
      .catch(() => null)
      .then((draft) => isOpen && setKept((current) => (current === undefined ? (draft ?? null) : current)));
    return () => {
      isOpen = false;
    };
  }, [id, userId]);
  // A phone that cannot keep it still sends it, and then leaving has to ask.
  const [isKept, setIsKept] = useState(true);
  const keep = useCallback(
    (draft: RequirementDraft) => {
      if (userId === undefined) return;
      void requirementDraft.save(userId, draft).then(
        () => setIsKept(true),
        () => setIsKept(false),
      );
    },
    [userId],
  );
  const drop = () => void requirementDraft.clear().catch(() => undefined);
  const clear = () => {
    drop();
    setFailure('');
    setKept(null);
    setFormKey((key) => key + 1);
    AccessibilityInfo.announceForAccessibility('Form cleared');
  };
  const saved = id ? mine.data?.find((requirement) => requirement.id === id) : undefined;

  if (block) return <BlockedPage block={block} leading="back" />;

  if (id) {
    if (mine.isPending) {
      return (
        <RequirementsPage title={FORM_TITLE} leading="close">
          <View style={styles.loading}>
            <LoadingSkeleton label="Loading your requirement" variant="row" count={1} />
          </View>
        </RequirementsPage>
      );
    }
    // A refetch that fails over what is already loaded must not throw away what is being typed.
    if (mine.error && !mine.data) {
      return (
        <RequirementsPage title={FORM_TITLE} leading="close">
          <LoadFailed
            error={mine.error}
            title="Couldn’t load your requirement"
            message={describeFailure(mine.error, 'Could not load your requirements.')}
            onRetry={() => void mine.refetch()}
          />
        </RequirementsPage>
      );
    }
    if (!saved) return <GonePanel all={mine.data ?? []} />;
    if (saved.status === 'removed') return <RemovedPanel requirement={saved} />;
  }

  if (posted) {
    return (
      <PostedPanel
        requirement={posted}
        onAnother={() => {
          setPosted(null);
          setFormKey((key) => key + 1);
        }}
      />
    );
  }

  // The API holds the cap too; this saves typing a form that cannot be sent.
  if (!id && mine.data && !canOpenAnother(mine.data)) return <LimitPanel all={mine.data} />;
  if (!saved && kept === undefined) return null;
  // A slow account can take seconds to say its city: not a blank screen with no way out.
  if (!saved && city === undefined) {
    return (
      <RequirementsPage title={FORM_TITLE} leading="close">
        <View style={styles.loading}>
          <LoadingSkeleton label="Opening the form" variant="row" count={1} />
        </View>
      </RequirementsPage>
    );
  }

  const submit = async (draft: RequirementDraft) => {
    setFailure('');
    try {
      if (saved) {
        const patch = toPatch(draft, saved);
        // Nothing changed: the API refuses an empty change, and there is nothing to save.
        if (Object.keys(patch).length > 0) await update.mutateAsync({ id: saved.id, patch });
        setChanged(true);
      } else {
        const sent = await post.mutateAsync(toRequest(draft));
        drop();
        setKept(null);
        setPosted(sent);
      }
    } catch (error) {
      setFailure(describeFailure(error, saved ? 'Could not save your changes.' : 'Could not post your requirement.'));
    }
  };

  return (
    <RequirementFormView
      key={`${saved?.id ?? 'new'}-${formKey}`}
      // One kept from before without a city gets it too.
      initial={saved ? fromRequirement(saved) : kept ? { ...kept, city: kept.city || blank.city } : blank}
      blank={saved ? undefined : blank}
      title={saved ? 'Change your requirement' : FORM_TITLE}
      saved={saved}
      submitLabel={saved ? 'Save changes' : 'Post it'}
      onSubmit={submit}
      failure={failure}
      isSending={post.isPending || update.isPending}
      canLeaveFreely={isChanged || user === null}
      isKept={!saved && isKept}
      onChange={saved ? undefined : keep}
      onClear={saved ? undefined : clear}
      onDiscard={saved ? undefined : drop}
    />
  );
}

const styles = StyleSheet.create({ loading: { padding: pageEdge } });
