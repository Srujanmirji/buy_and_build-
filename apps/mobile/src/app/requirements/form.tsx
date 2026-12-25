import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { BlockedPage } from '@/features/account/BlockedPage';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { GonePanel } from '@/features/requirements/GonePanel';
import { LimitPanel } from '@/features/requirements/LimitPanel';
import { PostedPanel } from '@/features/requirements/PostedPanel';
import { RequirementFormView } from '@/features/requirements/RequirementFormView';
import { FORM_LABEL, RequirementsPage } from '@/features/requirements/RequirementsPage';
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
  const [posted, setPosted] = useState(false);
  const [isChanged, setChanged] = useState(false);
  const [formKey, setFormKey] = useState(0);
  // Not from `submit`: the form must first draw without its leave question, or it would hold this Back.
  useEffect(() => {
    if (isChanged) router.back();
  }, [isChanged]);
  const saved = id ? mine.data?.find((requirement) => requirement.id === id) : undefined;

  if (block) return <BlockedPage block={block} leading="back" />;

  if (id) {
    if (mine.isPending) {
      return (
        <RequirementsPage label={FORM_LABEL}>
          <View style={styles.loading}>
            <LoadingSkeleton label="Loading your requirement" variant="row" count={1} />
          </View>
        </RequirementsPage>
      );
    }
    // A refetch that fails over what is already loaded must not throw away what is being typed.
    if (mine.error && !mine.data) {
      return (
        <RequirementsPage label={FORM_LABEL}>
          <LoadFailed
            error={mine.error}
            title="Couldn’t load your requirement"
            message={describeFailure(mine.error, 'Could not load your requirements.')}
            onRetry={() => void mine.refetch()}
          />
        </RequirementsPage>
      );
    }
    if (!saved) {
      return (
        <RequirementsPage label={FORM_LABEL}>
          <GonePanel title="This requirement is gone" message="It was deleted, or it is not yours." />
        </RequirementsPage>
      );
    }
    if (saved.status === 'removed') {
      return (
        <RequirementsPage label={FORM_LABEL}>
          <GonePanel
            title="This requirement was removed"
            message="Our team removed it, so it cannot be changed. You can delete it, or post a new one."
          />
        </RequirementsPage>
      );
    }
  }

  if (posted) {
    return (
      <PostedPanel
        onAnother={() => {
          setPosted(false);
          setFormKey((key) => key + 1);
        }}
      />
    );
  }

  // The API holds the cap too; this saves typing a form that cannot be sent.
  if (!id && mine.data && !canOpenAnother(mine.data)) return <LimitPanel />;

  const submit = async (draft: RequirementDraft) => {
    setFailure('');
    try {
      if (saved) {
        const patch = toPatch(draft, saved);
        // Nothing changed: the API refuses an empty change, and there is nothing to save.
        if (Object.keys(patch).length > 0) await update.mutateAsync({ id: saved.id, patch });
        setChanged(true);
      } else {
        await post.mutateAsync(toRequest(draft));
        setPosted(true);
      }
    } catch (error) {
      setFailure(describeFailure(error, saved ? 'Could not save your changes.' : 'Could not post your requirement.'));
    }
  };

  return (
    <RequirementFormView
      key={`${saved?.id ?? 'new'}-${formKey}`}
      initial={saved ? fromRequirement(saved) : NEW_DRAFT}
      title={saved ? 'Change your requirement' : 'Post what you are looking for'}
      saved={saved}
      submitLabel={saved ? 'Save changes' : 'Post requirement'}
      onSubmit={submit}
      failure={failure}
      isSending={post.isPending || update.isPending}
      canLeaveFreely={isChanged || user === null}
    />
  );
}

const styles = StyleSheet.create({ loading: { padding: pageEdge } });
