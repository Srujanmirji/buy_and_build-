import { useEffect, useState } from 'react';
import type { AgentApplicationStatus } from '@buybuild/contracts/types';
import { fetchMyAgentApplication } from './agent.api';

type State =
  | { phase: 'loading' }
  | { phase: 'error'; message: string }
  | { phase: 'ready'; application: AgentApplicationStatus | null };

/** The signed-in account's application, as the server has it. */
export function useMyAgentApplication(isSignedIn: boolean): State {
  const [state, setState] = useState<State>({ phase: 'loading' });

  useEffect(() => {
    if (!isSignedIn) return;

    let isCurrent = true;
    fetchMyAgentApplication()
      .then((application) => isCurrent && setState({ phase: 'ready', application }))
      .catch((cause: unknown) => {
        if (isCurrent) {
          setState({
            phase: 'error',
            message: cause instanceof Error ? cause.message : 'Could not load your application.',
          });
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [isSignedIn]);

  return state;
}
