import { useState } from 'react';
import type { UserProfile } from '@buybuild/contracts/types';
import { useSession } from '@/lib/sessionContext';
import {
  afterSave,
  canSaveProfile,
  cleanProfileField,
  draftFrom,
  firstInvalid,
  hasUnsavedProfile,
  unsavedCount,
  profilePatch,
  profileSaveProblem,
  validateProfile,
  type ProfileField,
} from './profileForm';
import { useUpdateProfile } from './useProfile';

/**
 * Edit profile, for a sheet or a page. The form starts from `profile` once and
 * is re-based only by its own saves, so a background reload never overwrites
 * what is being typed. Keep the component that calls this mounted once it has a
 * profile: a 401 empties the cache, and unmounting would drop the typing.
 */
export function useProfileEditor(profile: UserProfile) {
  const { user } = useSession();
  const [form, setForm] = useState(() => {
    const saved = draftFrom(profile);
    return { draft: saved, original: saved };
  });
  const [isSubmitted, setSubmitted] = useState(false);
  // Left at least once: until then a half-typed answer is not a mistake.
  const [left, setLeft] = useState<readonly ProfileField[]>([]);
  const save = useUpdateProfile();

  const canSave = canSaveProfile(user?.id, profile.id);
  const errors = validateProfile(form.draft, form.original);
  const shown = isSubmitted
    ? errors
    : Object.fromEntries(
        Object.entries(errors).filter(([field]) => left.some((each) => each === field)),
      );
  const refused = profileSaveProblem(save.error);

  return {
    draft: form.draft,
    errors: refused?.field ? { ...shown, [refused.field]: refused.message } : shown,
    /** Why the server refused, for beside the Save button. */
    problem: refused?.message ?? '',
    /** The first field shown as wrong: the button names it. */
    toFix: firstInvalid(shown),
    /** The first wrong field, shown or not: Save goes to it. */
    invalid: firstInvalid(errors),
    unsaved: unsavedCount(form.draft, form.original),
    isDirty: hasUnsavedProfile(form.draft, form.original),
    isSaving: save.isPending,
    isSaved: save.isSuccess,
    /** The session ended, or became someone else's, while the form was open: nothing is saved. */
    isSignedOut: !canSave,
    set: (field: ProfileField, text: string) => {
      // Resetting a running save would drop its answer.
      if (!save.isPending) save.reset();
      setForm((current) => ({
        ...current,
        draft: { ...current.draft, [field]: cleanProfileField(field, text) },
      }));
    },
    leave: (field: ProfileField) =>
      setLeft((current) => (current.includes(field) ? current : [...current, field])),
    save: () => {
      setSubmitted(true);
      const patch = profilePatch(form.draft, form.original);
      if (
        !canSave ||
        save.isPending ||
        Object.keys(errors).length > 0 ||
        Object.keys(patch).length === 0
      )
        return;
      const sent = form.draft;
      save.mutate(patch, {
        onSuccess: (saved) => {
          setSubmitted(false);
          setForm((current) => afterSave(current.draft, sent, draftFrom(saved)));
        },
      });
    },
  };
}
