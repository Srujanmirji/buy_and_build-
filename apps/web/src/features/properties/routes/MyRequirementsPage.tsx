import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { MetaFunction } from 'react-router';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { fetchMyRequirements } from '../../../shared/api/requirements.api';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import '../post-property.css';
import '../requirements.css';
import { MyRequirementCard } from '../components/requirements/MyRequirementCard';

export const meta: MetaFunction = () => [
  { title: 'My requirements — Buy N Build' },
  // Someone's own list, behind sign-in.
  { name: 'robots', content: 'noindex' },
];

type Loaded = { state: 'loading' } | { state: 'failed'; message: string } | { state: 'ready'; items: MyBuyerRequirement[] };

/** What the signed-in buyer has posted, and who has answered. */
export function MyRequirementsPage() {
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });

  const [blocksVersion, setBlocksVersion] = useState(0);

  // Only the newest read counts: one from a block can arrive after the one from its Undo.
  const latestRead = useRef(0);
  const read = () => {
    const thisRead = (latestRead.current += 1);
    fetchMyRequirements().then(
      (items) => {
        if (thisRead === latestRead.current) setLoaded({ state: 'ready', items });
      },
      (cause: unknown) => {
        if (thisRead !== latestRead.current) return;
        const message = cause instanceof Error ? cause.message : 'Could not load your requirements.';
        // A refresh that fails leaves the list, and the Undo in it, where they are.
        setLoaded((current) => (current.state === 'ready' ? current : { state: 'failed', message }));
      },
    );
  };
  const load = () => {
    setLoaded({ state: 'loading' });
    read();
  };
  useEffect(load, []);

  const change = (next: (items: MyBuyerRequirement[]) => MyBuyerRequirement[]) =>
    setLoaded((current) => (current.state === 'ready' ? { state: 'ready', items: next(current.items) } : current));

  return (
    <div className="property-container property-post">
      <div className="requirements-page">
        <header>
          <h1>My requirements</h1>
          <p>What you are looking for, and the agents, builders and owners who have answered.</p>
          <div className="requirements-tabs">
            <Link to="/properties/requirements/new">Post a requirement</Link>
            <Link to="/properties/requirements/browse">Browse buyer requirements</Link>
          </div>
        </header>

        {loaded.state === 'loading' ? <p role="status">Loading your requirements…</p> : null}
        {loaded.state === 'failed' ? (
          <div role="alert">
            <p className="property-post-error">{loaded.message}</p>
            <div className="requirements-actions">
              <button type="button" onClick={load}>
                Try again
              </button>
            </div>
          </div>
        ) : null}
        {loaded.state === 'ready' && loaded.items.length === 0 ? (
          <div className="requirements-empty">
            <p>You have not posted a requirement yet.</p>
            <Link className="requirements-link" to="/properties/requirements/new">
              Post what you are looking for
            </Link>
          </div>
        ) : null}
        {loaded.state === 'ready' && loaded.items.length > 0 ? (
          <ul className="requirements-list">
            {loaded.items.map((item) => (
              <MyRequirementCard
                key={item.id}
                requirement={item}
                blocksVersion={blocksVersion}
                onBlocksChanged={() => {
                  // The counts and any open responses, without clearing the screen.
                  setBlocksVersion((version) => version + 1);
                  read();
                }}
                onChanged={(next) => change((items) => items.map((current) => (current.id === next.id ? next : current)))}
                onDeleted={(id) => change((items) => items.filter((current) => current.id !== id))}
              />
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default MyRequirementsPage;
export { RouteErrorBoundary as ErrorBoundary };
