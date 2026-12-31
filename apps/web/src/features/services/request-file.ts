import { apiFetch } from '../../shared/api/api-origin';
import { problemFrom } from '../../shared/api/problem';
import { settleUpload } from '../../shared/lib/settle-upload';
import { workspace } from './services.api';

/** A file on a service request. Throws what the server said, or the browser's own failure. */
export async function sendRequestFile(
  requestId: string,
  file: File,
  signal: AbortSignal,
): Promise<void> {
  const response = await apiFetch(`/v1/services/requests/${requestId}/attachment`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': file.type, 'x-file-name': file.name },
    body: file,
    signal,
  });
  if (!response.ok) {
    throw await problemFrom(response, 'Attachment could not upload. Check its type and size.');
  }
}

/** Whether the request now holds a file that is not one of `known`. */
export async function holdsNewFile(requestId: string, known: readonly string[]): Promise<boolean> {
  const { requests } = await workspace();
  const request = requests.find((each) => each.id === requestId);
  return request?.attachments.some((a) => !known.includes(a.id)) ?? false;
}

export const settleRequestFile = (requestId: string, known: readonly string[]) =>
  settleUpload(() => holdsNewFile(requestId, known));
