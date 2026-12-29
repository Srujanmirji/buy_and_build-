import { Navigate, useParams, useSearchParams } from 'react-router';
import { editListingPath } from '@buybuild/utils/listing-form/post-health';
import { useSession } from '../../../shared/stores/session.store';
import { useMyAgentApplication } from '../use-my-agent-application';

/** Applicants who represent a builder or developer post as the builder. */
const BUILDER_TYPES: readonly string[] = ['developer_representative', 'builder_representative'];

/** One object for every render: `Navigate` starts again whenever its state is a new one. */
const RETURN_TO_LISTINGS = { returnTo: '/agent/listings' };

/**
 * The agent portal's old listing addresses, now served by the shared post form
 * (the one owners use): a new listing opens it with the poster's role chosen,
 * an existing one opens its edit page. Both come back to /agent/listings.
 * Reached only inside the agent workspace guard.
 */
export function AgentListingRedirect() {
  const { listingId } = useParams();
  const [params] = useSearchParams();
  const session = useSession();
  const application = useMyAgentApplication(!!session);

  if (listingId) return <Navigate to={editListingPath(listingId)} state={RETURN_TO_LISTINGS} replace />;

  // An explicit ?role wins; otherwise the agent's own application says which they are.
  const asked = params.get('role');
  if (asked !== 'agent' && asked !== 'builder' && application.phase === 'loading') {
    return (
      <p role="status" className="py-16 text-center text-sm font-bold text-slate-500">
        Opening the form…
      </p>
    );
  }
  const isBuilder =
    asked === 'builder' ||
    (asked !== 'agent' &&
      application.phase === 'ready' &&
      BUILDER_TYPES.includes(application.application?.agentType ?? ''));

  return <Navigate to={`/properties/post?role=${isBuilder ? 'builder' : 'agent'}`} state={RETURN_TO_LISTINGS} replace />;
}

export default AgentListingRedirect;
