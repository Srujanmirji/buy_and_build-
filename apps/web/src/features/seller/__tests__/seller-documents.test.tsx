import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { DocumentUpload } from '../../../shared/components/DocumentUpload';
import { BankStep } from '../components/steps/BankStep';
import { BusinessStep } from '../components/steps/BusinessStep';
import { IdentityStep } from '../components/steps/IdentityStep';
import { EMPTY_SELLER_APPLICATION } from '../empty-application';
import * as client from '../seller.api';

// Through the namespace, so the spies each test installs are the ones called.
const API = {
  list: () => client.fetchMyApplicationDocuments(),
  upload: (kind: string, file: File, signal?: AbortSignal) => client.uploadApplicationDocument(kind, file, signal),
  remove: (id: string) => client.removeApplicationDocument(id),
};

const KINDS = [
  { kind: 'aadhaar', label: 'Aadhaar card copy' },
  { kind: 'pan', label: 'PAN card copy' },
];

const stored = (over: Record<string, unknown> = {}) => ({
  id: 'doc-1',
  kind: 'aadhaar',
  contentType: 'application/pdf',
  sizeBytes: 204_800,
  originalName: 'aadhaar.pdf',
  uploadedAt: '2026-09-10T00:00:00.000Z',
  ...over,
});

const pick = (label: RegExp, file: File) =>
  fireEvent.change(screen.getByLabelText(label), { target: { files: [file] } });

describe('sending a document with the application', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  test('saying no to the question keeps the document', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    vi.spyOn(client, 'fetchMyApplicationDocuments').mockResolvedValue([stored()] as never);
    const remove = vi.spyOn(client, 'removeApplicationDocument');

    render(<DocumentUpload kinds={KINDS} api={API} />);
    fireEvent.click(await screen.findByRole('button', { name: /remove/i }));

    expect(window.confirm).toHaveBeenCalledWith('Delete this document? It cannot be brought back.');
    expect(remove).not.toHaveBeenCalled();
    expect(screen.getByText(/aadhaar\.pdf/)).toBeInTheDocument();
  });

  const sendThenCancel = async () => {
    vi.spyOn(client, 'uploadApplicationDocument').mockImplementation(
      (_kind, _file, signal) =>
        new Promise((_resolve, reject) => signal?.addEventListener('abort', () => reject(new Error('stopped')))),
    );
    render(<DocumentUpload kinds={KINDS} api={API} />);
    await screen.findByText(/Documents/i);
    pick(/aadhaar card copy/i, new File(['x'], 'aadhaar.pdf', { type: 'application/pdf' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel upload' }));
  };

  test('a file on its way can be cancelled', async () => {
    vi.spyOn(client, 'fetchMyApplicationDocuments').mockResolvedValue([]);
    await sendThenCancel();

    const alert = await screen.findByRole('alert', {}, { timeout: 4000 });
    expect(alert).toHaveTextContent('Upload cancelled.');
    expect(screen.queryByRole('button', { name: 'Cancel upload' })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText(/aadhaar card copy/i)).toHaveFocus());
  });

  test('a cancelled file that was stored anyway is shown as sent', async () => {
    vi.spyOn(client, 'fetchMyApplicationDocuments')
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValue([stored()] as never);
    await sendThenCancel();

    expect(await screen.findByText(/aadhaar\.pdf/, {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove' })).toBeInTheDocument();
    expect(screen.queryByText('Upload cancelled.')).not.toBeInTheDocument();
  });

  test('after a cancel, a list that cannot be read is not called cancelled', async () => {
    vi.spyOn(client, 'fetchMyApplicationDocuments')
      .mockResolvedValueOnce([])
      .mockRejectedValue(new Error('offline'));
    await sendThenCancel();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Check whether it was sent before you try again.',
    );
  });

  test('a chosen file is uploaded and then shown as sent', async () => {
    // What was here before showed a green tick without the file ever leaving
    // the browser. Nothing may claim success before the server has said so.
    vi.spyOn(client, 'fetchMyApplicationDocuments').mockResolvedValue([]);
    const upload = vi.spyOn(client, 'uploadApplicationDocument').mockResolvedValue(stored() as never);

    render(<DocumentUpload kinds={KINDS} api={API} />);
    await screen.findByText(/Documents/i);

    pick(/aadhaar card copy/i, new File(['x'], 'aadhaar.pdf', { type: 'application/pdf' }));

    await waitFor(() => expect(screen.getByText(/aadhaar\.pdf/)).toBeInTheDocument());
    expect(upload).toHaveBeenCalledWith('aadhaar', expect.any(File), expect.any(AbortSignal));
  });

  test('what was already sent shows on arrival, so nobody uploads it twice', async () => {
    vi.spyOn(client, 'fetchMyApplicationDocuments').mockResolvedValue([stored()] as never);

    render(<DocumentUpload kinds={KINDS} api={API} />);

    expect(await screen.findByText(/aadhaar\.pdf/)).toBeInTheDocument();
    expect(screen.getByText(/not sent yet/i)).toBeInTheDocument();
  });

  test('a file over 8MB is refused before it is uploaded', async () => {
    // The server's limit is the real one; this saves an applicant on a phone
    // connection from sending 30MB to be told no.
    vi.spyOn(client, 'fetchMyApplicationDocuments').mockResolvedValue([]);
    const upload = vi.spyOn(client, 'uploadApplicationDocument');

    render(<DocumentUpload kinds={KINDS} api={API} />);
    await screen.findByText(/Documents/i);

    const huge = new File(['x'], 'big.pdf', { type: 'application/pdf' });
    Object.defineProperty(huge, 'size', { value: 30 * 1024 * 1024 });
    pick(/aadhaar card copy/i, huge);

    expect(await screen.findByRole('alert')).toHaveTextContent(/limit is 8MB/i);
    expect(upload).not.toHaveBeenCalled();
  });

  test('a failed upload says so and does not show the file as sent', async () => {
    vi.spyOn(client, 'fetchMyApplicationDocuments').mockResolvedValue([]);
    vi.spyOn(client, 'uploadApplicationDocument').mockRejectedValue(
      new Error('That file is not a PDF or an image.'),
    );

    render(<DocumentUpload kinds={KINDS} api={API} />);
    await screen.findByText(/Documents/i);

    pick(/aadhaar card copy/i, new File(['x'], 'notes.txt', { type: 'text/plain' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/not a PDF or an image/i);
    expect(screen.queryByText(/notes\.txt/)).not.toBeInTheDocument();
  });

  test('removing a document takes it off the list', async () => {
    vi.spyOn(client, 'fetchMyApplicationDocuments').mockResolvedValue([stored()] as never);
    const remove = vi.spyOn(client, 'removeApplicationDocument').mockResolvedValue(undefined);

    render(<DocumentUpload kinds={KINDS} api={API} />);
    fireEvent.click(await screen.findByRole('button', { name: /remove/i }));

    await waitFor(() => expect(remove).toHaveBeenCalledWith('doc-1'));
    await waitFor(() => expect(screen.getAllByText(/not sent yet/i)).toHaveLength(2));
  });

  test('an earlier upload the form no longer asks for can still be seen and removed', async () => {
    // Aadhaar card images stopped being collected; one sent before that must
    // not vanish from view while it is still stored, and its owner can take it
    // back. It cannot be replaced, because nothing asks for it now.
    vi.spyOn(client, 'fetchMyApplicationDocuments').mockResolvedValue([stored()] as never);
    const remove = vi.spyOn(client, 'removeApplicationDocument').mockResolvedValue(undefined);

    render(<DocumentUpload kinds={[{ kind: 'pan', label: 'PAN card copy' }]} api={API} />);

    expect(await screen.findByText(/aadhaar\.pdf/)).toBeInTheDocument();
    expect(screen.getByText(/no longer needed/i)).toBeInTheDocument();
    expect(screen.getAllByLabelText(/./).filter((el) => el.getAttribute('type') === 'file')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: /remove/i }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith('doc-1'));
    await waitFor(() => expect(screen.queryByText(/aadhaar\.pdf/)).not.toBeInTheDocument());
  });

  test('every file input has a real label', async () => {
    // Two unlabelled file buttons side by side is a form where somebody sends
    // their PAN card as their Aadhaar.
    vi.spyOn(client, 'fetchMyApplicationDocuments').mockResolvedValue([]);

    render(<DocumentUpload kinds={KINDS} api={API} />);
    await screen.findByText(/Documents/i);

    expect(screen.getByLabelText(/aadhaar card copy/i)).toHaveAttribute('type', 'file');
    expect(screen.getByLabelText(/pan card copy/i)).toHaveAttribute('type', 'file');
  });
});

describe('each step of the application', () => {
  const sentAll = [
    'aadhaar',
    'pan',
    'address_proof',
    'gst_certificate',
    'business_proof',
    'bank_proof',
  ].map((kind, index) =>
    stored({ id: `1111111${index}-1111-4111-8111-111111111111`, kind, originalName: `${kind}.pdf` }),
  );
  const step = { onNext: vi.fn(), onBack: vi.fn(), onSaveDraft: vi.fn() };

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(sentAll));
  });

  test.each([
    ['Identity', <IdentityStep key="i" {...step} initialData={EMPTY_SELLER_APPLICATION.identity} />, ['pan', 'address_proof']],
    ['Business', <BusinessStep key="b" {...step} />, ['gst_certificate', 'business_proof']],
    ['Bank', <BankStep key="k" {...step} />, ['bank_proof']],
  ])('%s shows its own scans and the retired one, not those another step asks for', async (_name, element, own) => {
    // They were labelled "no longer needed", with a Remove button.
    render(element);

    await screen.findByText(/aadhaar\.pdf/);
    expect(screen.getAllByText(/no longer needed/i)).toHaveLength(1);
    expect(screen.getAllByText(/_proof\.pdf|_certificate\.pdf|pan\.pdf/).map((el) => el.textContent?.split('.')[0])).toEqual(own);
  });
});
