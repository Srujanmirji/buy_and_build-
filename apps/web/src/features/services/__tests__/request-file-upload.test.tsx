import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import type { ServiceRequest } from '@buybuild/contracts/types';
import { RequestFileUpload } from '../components/RequestFileUpload';
import { workspace } from '../services.api';

vi.mock('../services.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services.api')>()),
  workspace: vi.fn(),
}));

const request = { id: '22222222-2222-4222-8222-222222222222', attachments: [] };
const file = new File(['plan'], 'plan.pdf', { type: 'application/pdf' });
const holding = (attachments: { id: string; fileName: string }[]) => ({
  requests: [{ ...request, attachments } as unknown as ServiceRequest],
  jobs: [],
  offerings: [],
});

/** An upload that ends only when it is cancelled. */
const hanging = () =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(
    (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(new DOMException('Aborted', 'AbortError')),
        );
      }),
  );

beforeEach(() => vi.restoreAllMocks());

async function sendThenCancel() {
  const user = userEvent.setup();
  const onStored = vi.fn(() => Promise.resolve());
  render(<RequestFileUpload request={request as unknown as ServiceRequest} onStored={onStored} />);
  await user.upload(screen.getByLabelText(/Attach a brief/), file);
  await user.click(screen.getByRole('button', { name: 'Cancel upload' }));
  return { user, onStored };
}

it('cancels a file on its way and sends it again', async () => {
  const upload = hanging();
  vi.mocked(workspace).mockResolvedValue(holding([]));
  const { user, onStored } = await sendThenCancel();
  expect(screen.getByRole('status')).toHaveTextContent('Checking what was sent…');

  const said = await screen.findByRole('alert', {}, { timeout: 4000 });
  expect(said).toHaveTextContent('Upload cancelled.');
  await waitFor(() => expect(said).toHaveFocus());

  upload.mockResolvedValue(Response.json({ id: 'a1' }));
  await user.click(screen.getByRole('button', { name: 'Try the file again' }));
  expect(upload).toHaveBeenCalledTimes(2);
  expect(onStored).toHaveBeenCalled();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  await waitFor(() => expect(screen.getByLabelText(/Attach a brief/)).toHaveFocus());
});

it('says a cancelled file that was stored anyway was sent, and shows it', async () => {
  hanging();
  vi.mocked(workspace).mockResolvedValue(holding([{ id: 'a1', fileName: 'plan.pdf' }]));
  const { onStored } = await sendThenCancel();

  expect(await screen.findByRole('alert')).toHaveTextContent('It was already sent.');
  expect(onStored).toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Try the file again' })).not.toBeInTheDocument();
});
