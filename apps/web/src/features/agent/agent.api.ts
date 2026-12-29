import { problemFrom, problemError } from '../../shared/api/problem';
import {
  zAgentApplicationStatus,
  zAgentStanding,
  zApplicationDocument,
} from '@buybuild/contracts/schemas';
import type {
  AgentApplicationStatus,
  AgentApplicationType,
  AgentStanding,
  ApplicationDocument,
  SubmitAgentApplicationRequest,
} from '@buybuild/contracts/types';
import type { DocumentApi } from '../../shared/components/DocumentUpload';
import { apiFetch } from '../../shared/api/api-origin';

/**
 * Whether this account may use the agent workspace.
 *
 * The guard used to read localStorage, so setting one key in DevTools opened
 * the workspace. The pages behind it call real APIs that only ever return the
 * caller's own data, so what a stranger got was an empty workspace rather than
 * someone else's — but it was still the one role in the app with no
 * authentication at all.
 */
export async function fetchAgentStanding(): Promise<AgentStanding> {
  const response = await apiFetch('/v1/referral/agents/me', { credentials: 'include' });
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw problemError(response, json, 'Could not check your access.');
  }

  const parsed = zAgentStanding.safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

const APPLICATIONS = '/v1/agent-applications';

async function readStatus(response: Response, fallback: string): Promise<AgentApplicationStatus> {
  if (!response.ok) throw await problemFrom(response, fallback);

  const parsed = zAgentApplicationStatus.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** This account's agent application, or null if it has not started one. */
export async function fetchMyAgentApplication(): Promise<AgentApplicationStatus | null> {
  const response = await apiFetch(`${APPLICATIONS}/mine`, { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load your application.');

  const json: unknown = await response.json();
  if (json === null) return null;

  const parsed = zAgentApplicationStatus.safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** The wizard's first step: opens the application so documents can attach to it. */
export async function startAgentApplication(
  agentType: AgentApplicationType,
): Promise<AgentApplicationStatus> {
  const response = await apiFetch(`${APPLICATIONS}/draft`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ agentType }),
  });
  return readStatus(response, 'Could not start your application.');
}

/**
 * Sends the finished application. The full Aadhaar goes once, over HTTPS, so
 * the server can check it is twelve real digits; only its last four are kept.
 */
export async function submitAgentApplication(
  application: SubmitAgentApplicationRequest,
): Promise<AgentApplicationStatus> {
  const response = await apiFetch(APPLICATIONS, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(application),
  });
  return readStatus(response, 'Could not submit your application.');
}

/** An approved agent adds or changes their RERA registration; empty number clears it. */
export async function setMyAgentRera(number: string, state: string): Promise<AgentApplicationStatus> {
  const response = await apiFetch(`${APPLICATIONS}/rera`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ number, state }),
  });
  return readStatus(response, 'Could not save your RERA number.');
}

async function readDocument(response: Response, fallback: string): Promise<ApplicationDocument> {
  if (!response.ok) throw await problemFrom(response, fallback);

  const parsed = zApplicationDocument.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** The agent application's scans, for the shared DocumentUpload. */
export const AGENT_DOCUMENTS: DocumentApi = {
  async list() {
    const response = await apiFetch(`${APPLICATIONS}/documents`, { credentials: 'include' });
    if (!response.ok) throw await problemFrom(response, 'Could not load your documents.');

    const parsed = zApplicationDocument.array().safeParse(await response.json());
    if (!parsed.success) throw new Error('The server returned an unexpected response.');
    return parsed.data;
  },
  async upload(kind, file, signal) {
    const response = await apiFetch(
      `${APPLICATIONS}/documents/${encodeURIComponent(kind)}?name=${encodeURIComponent(file.name)}`,
      {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': file.type },
        body: file,
        signal,
      },
    );
    return readDocument(response, 'Could not upload that document.');
  },
  async remove(id) {
    const response = await apiFetch(`${APPLICATIONS}/documents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (!response.ok) throw await problemFrom(response, 'Could not remove that document.');
  },
};
