import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { RequirementFormView } from '@/features/requirements/RequirementFormView';
import { RequirementsPage } from '@/features/requirements/RequirementsPage';
import {
  EMPTY_REQUIREMENT_DRAFT,
  MAX_OPEN_REQUIREMENTS,
  fromRequirement,
  toPatch,
  toRequest,
  type RequirementDraft,
} from '@/features/requirements/requirementForm';
import { CAP_MESSAGE, canOpenAnother } from '@/features/requirements/requirementState';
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
  const [failure, setFailure] = useState('');
  const [posted, setPosted] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const saved = id ? mine.data?.find((requirement) => requirement.id === id) : undefined;

  if (id) {
    if (mine.isPending) {
      return (
        <RequirementsPage>
          <View style={styles.loading}>
            <LoadingSkeleton label="Loading your requirement" variant="row" count={1} />
          </View>
        </RequirementsPage>
      );
    }
    if (mine.error) {
      return (
        <RequirementsPage>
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
        <RequirementsPage>
          <ScreenState
            kind="empty"
            title="This requirement is gone"
            message="It was deleted, or it is not yours."
            action={{ label: 'My requirements', onPress: () => router.replace('/requirements') }}
          />
        </RequirementsPage>
      );
    }
    if (saved.status === 'removed') {
      return (
        <RequirementsPage>
          <ScreenState
            kind="empty"
            title="This requirement was removed"
            message="Our team removed it, so it cannot be changed. You can delete it, or post a new one."
            action={{ label: 'My requirements', onPress: () => router.replace('/requirements') }}
          />
        </RequirementsPage>
      );
    }
  }

  if (posted) {
    return (
      <RequirementsPage>
        <ScreenState
          kind="empty"
          title="Your requirement is posted"
          message="Approved agents, builders and owners with a listing our team has checked can see it and respond. We notify you when someone does; the responses collect under My requirements."
          action={{ label: 'View my requirements', onPress: () => router.replace('/requirements') }}
          secondaryAction={{
            label: 'Post another',
            onPress: () => {
              setPosted(false);
              setFormKey((key) => key + 1);
            },
          }}
        />
      </RequirementsPage>
    );
  }

  // The API holds the cap too; this saves typing a form that cannot be sent.
  if (!id && mine.data && !canOpenAnother(mine.data)) {
    return (
      <RequirementsPage>
        <ScreenState
          kind="empty"
          title={`${MAX_OPEN_REQUIREMENTS} requirements are open`}
          message={CAP_MESSAGE}
          action={{ label: 'My requirements', onPress: () => router.replace('/requirements') }}
        />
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
        router.back();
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
    />
  );
}

const styles = StyleSheet.create({ loading: { padding: pageEdge } });
