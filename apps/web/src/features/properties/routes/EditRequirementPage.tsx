import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { MetaFunction } from 'react-router';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { fetchMyRequirements, updateRequirement } from '../../../shared/api/requirements.api';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import '../post-property.css';
import '../requirements.css';
import { RequirementForm } from '../components/requirements/RequirementForm';
import { fromRequirement, toPatch } from '../requirement-form';

export const meta: MetaFunction = () => [
  { title: 'Change your requirement — Buy N Build' },
  { name: 'robots', content: 'noindex' },
];

type Loaded = { state: 'loading' } | { state: 'failed'; message: string } | { state: 'ready'; requirement: MyBuyerRequirement | null };

/** Change a requirement you posted. Only what changed is sent. */
export function EditRequirementPage() {
  const { requirementId } = useParams();
  const navigate = useNavigate();
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });

  useEffect(() => {
    let isCurrent = true;
    fetchMyRequirements().then(
      (all) => isCurrent && setLoaded({ state: 'ready', requirement: all.find((item) => item.id === requirementId) ?? null }),
      (cause: unknown) =>
        isCurrent &&
        setLoaded({ state: 'failed', message: cause instanceof Error ? cause.message : 'Could not load your requirement.' }),
    );
    return () => {
      isCurrent = false;
    };
  }, [requirementId]);

  const back = <Link className="requirements-link" to="/properties/requirements/mine">Back to my requirements</Link>;
  let body;
  if (loaded.state === 'loading') {
    body = <p role="status">Loading…</p>;
  } else if (loaded.state === 'failed') {
    body = <p role="alert" className="property-post-error">{loaded.message}</p>;
  } else if (!loaded.requirement) {
    body = <p role="alert" className="property-post-error">We could not find that requirement. It may have been deleted.</p>;
  } else if (loaded.requirement.status === 'removed') {
    body = (
      <p role="alert" className="property-post-error">
        Our team removed this requirement, so it cannot be changed.
      </p>
    );
  } else {
    const saved = loaded.requirement;
    body = (
      <RequirementForm
        initial={fromRequirement(saved)}
        saved={saved}
        submitLabel="Save changes"
        busyLabel="Saving…"
        onSubmit={async (draft) => {
          const patch = toPatch(draft, saved);
          if (Object.keys(patch).length > 0) await updateRequirement(saved.id, patch);
          navigate('/properties/requirements/mine');
        }}
      />
    );
  }

  return (
    <div className="property-container property-post">
      <div className="requirements-page">
        <header>
          <h1>Change your requirement</h1>
          <p>{back}</p>
        </header>
        {body}
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default EditRequirementPage;
export { RouteErrorBoundary as ErrorBoundary };
