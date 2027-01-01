import type { MetaFunction } from 'react-router';
import { Link, useSearchParams } from 'react-router';

import {
  DELETION_ERASED,
  DELETION_FINAL,
  DELETION_TAKEN_DOWN,
  deletionBlockedNote,
  deletionKept,
} from '../../../shared/lib/account-deletion-copy';
import { useIsOrderingOpen } from '../../../shared/hooks/use-materials-ordering';
import { SUPPORT_EMAIL } from '../../../shared/lib/contact-details';
import { useSession } from '../../../shared/stores/session.store';
import { LegalDocumentLayout } from '../components/LegalDocumentLayout';
import type { LegalDocument } from '../legal-content';
import { pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

const accountDeletion = (isOrdering: boolean): LegalDocument => ({
  title: 'Delete your account',
  subtitle: 'How to delete your Buy N Build account, and what happens to your data',
  lastUpdated: '31 December 2026',
  intro:
    'You can delete your Buy N Build account yourself, on the website or in the Buy N Build app. You confirm it with a code we text to your registered number.',
  sections: [
    {
      id: 'how',
      heading: 'How to delete it',
      paragraphs: [],
      bullets: [
        'On the website: sign in, open Account › Profile, and choose Delete account.',
        'In the Buy N Build app: open Account, then Delete account.',
        `Can’t sign in, for example because you no longer have the number? Email ${SUPPORT_EMAIL} from the email on your account, or with your registered number, and we will verify it is yours and delete the account.`,
      ],
    },
    { id: 'erased', heading: 'What is erased', paragraphs: [], bullets: [...DELETION_ERASED] },
    { id: 'taken-down', heading: 'What is taken down', paragraphs: [], bullets: [...DELETION_TAKEN_DOWN] },
    {
      id: 'kept',
      heading: 'What we keep, and why',
      paragraphs: [DELETION_FINAL],
      bullets: deletionKept(isOrdering),
    },
    { id: 'before', heading: 'Before you delete', paragraphs: [deletionBlockedNote(isOrdering)] },
  ],
});

/**
 * Public: reachable without signing in. Google Play requires a web address
 * where people can request deletion, and this is it; it leads into the same
 * flow as the account page. `?deleted=1` is where that flow lands afterwards.
 */
export function DeleteAccountPage() {
  const isOrdering = useIsOrderingOpen();
  const [searchParams] = useSearchParams();
  const session = useSession();
  const isDeleted = searchParams.get('deleted') === '1';
  const target = '/account/profile#delete-account';

  return (
    <LegalDocumentLayout document={accountDeletion(isOrdering)}>
      <div className="mt-6 rounded-xl border border-outline-variant bg-surface-container-low p-4 sm:p-5">
        {isDeleted ? (
          <p role="status" className="text-sm font-bold text-on-surface">
            Your account has been deleted and you have been signed out. Thank you for using Buy N
            Build.
          </p>
        ) : (
          <>
            <p className="text-sm text-on-surface">
              {session ? 'You’re signed in.' : 'Sign in with your number to continue.'}
            </p>
            <Link
              to={session ? target : `/auth?redirect=${encodeURIComponent(target)}`}
              className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-error px-5 text-sm font-bold text-on-error hover:bg-on-error-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error focus-visible:ring-offset-2"
            >
              {session ? 'Go to Delete account' : 'Sign in to delete your account'}
            </Link>
          </>
        )}
      </div>
    </LegalDocumentLayout>
  );
}

export const meta: MetaFunction = ({ matches }) =>
  publicPageTags({
    title: 'Delete your account — Buy N Build',
    description: 'How to delete your Buy N Build account, what is erased, and what is kept.',
    url: pageUrl(matches, '/delete-account'),
  });

// Route module: the framework renders the default export for this path.
export default DeleteAccountPage;
