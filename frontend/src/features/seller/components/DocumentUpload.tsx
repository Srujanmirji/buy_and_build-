import { useEffect, useState } from 'react';
import type { ApplicationDocument } from '@buybuild/contracts/types';
import {
  fetchMyApplicationDocuments,
  removeApplicationDocument,
  uploadApplicationDocument,
} from '../seller.client';

/**
 * The upload that replaced a lie.
 *
 * What was here before showed drag-and-drop boxes that produced "✓ Upload
 * Complete" and a green tick without the file ever leaving the browser — the
 * handler was called `handleSimulateUpload`. A seller uploaded their Aadhaar,
 * saw it succeed, and nothing was stored. Then it was replaced by a notice
 * saying uploads were not accepted, which was at least true.
 *
 * Now the file goes to the server and a reviewer can open it. The states that
 * matter are the ones that used to be faked: uploading is visible, a failure
 * says what went wrong, and nothing claims success until the server has said so.
 */
interface DocumentUploadProps {
  /** Which scans this step asks for, in the order the step asks for them. */
  kinds: { kind: string; label: string }[];
}

const ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';
const MAX_BYTES = 8 * 1024 * 1024;

export function DocumentUpload({ kinds }: DocumentUploadProps) {
  const [documents, setDocuments] = useState<ApplicationDocument[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState('');

  useEffect(() => {
    let isCurrent = true;

    fetchMyApplicationDocuments()
      .then((rows) => isCurrent && setDocuments(rows))
      .catch((cause: unknown) => {
        if (isCurrent) {
          setLoadFailed(cause instanceof Error ? cause.message : 'Could not load your documents.');
        }
      })
      .finally(() => isCurrent && setIsLoading(false));

    return () => {
      isCurrent = false;
    };
  }, []);

  if (isLoading) {
    return <p className="text-xs text-on-surface-variant">Checking what you have sent…</p>;
  }

  return (
    <div className="space-y-3 rounded-xl border border-outline-variant p-5">
      <div>
        <h3 className="font-heading text-sm font-bold text-on-surface">Documents</h3>
        <p className="text-xs leading-relaxed text-on-surface-variant">
          Clear scans, PDF or photo, up to 8MB each. Only our verification team can open these.
        </p>
      </div>

      {loadFailed !== '' && (
        <p role="alert" className="text-xs font-bold text-rose-700">
          {loadFailed}
        </p>
      )}

      <ul className="space-y-2">
        {kinds.map(({ kind, label }) => (
          <DocumentRow
            key={kind}
            kind={kind}
            label={label}
            document={documents.find((d) => d.kind === kind) ?? null}
            onChanged={(next) =>
              setDocuments((current) => [...current.filter((d) => d.kind !== kind), ...next])
            }
          />
        ))}
      </ul>
    </div>
  );
}

function DocumentRow({
  kind,
  label,
  document,
  onChanged,
}: {
  kind: string;
  label: string;
  document: ApplicationDocument | null;
  onChanged: (next: ApplicationDocument[]) => void;
}) {
  const [isBusy, setIsBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const inputId = `document-${kind}`;

  /**
   * Size is checked here as well as on the server.
   *
   * Not instead of — the server's limit is the real one. This one saves an
   * applicant on a phone connection from uploading 30MB to be told no.
   */
  const send = (file: File) => {
    if (file.size > MAX_BYTES) {
      setFailure(`That file is ${Math.round(file.size / 1024 / 1024)}MB. The limit is 8MB.`);
      return;
    }

    setIsBusy(true);
    setFailure('');
    uploadApplicationDocument(kind, file)
      .then((saved) => onChanged([saved]))
      .catch((cause: unknown) =>
        setFailure(cause instanceof Error ? cause.message : 'Could not upload that.'),
      )
      .finally(() => setIsBusy(false));
  };

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-variant px-3 py-2">
      <div className="min-w-0">
        <label htmlFor={inputId} className="block text-xs font-bold text-on-surface">
          {label}
        </label>
        {document === null ? (
          <span className="text-[11px] text-on-surface-variant">Not sent yet</span>
        ) : (
          <span className="block truncate text-[11px] text-emerald-700">
            {document.originalName} · {Math.max(1, Math.round(document.sizeBytes / 1024))} KB
          </span>
        )}
        {failure !== '' && (
          <span role="alert" className="block text-[11px] font-bold text-rose-700">
            {failure}
          </span>
        )}
      </div>

      <div className="flex items-center gap-3">
        <input
          id={inputId}
          type="file"
          accept={ACCEPT}
          disabled={isBusy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Cleared so choosing the same file twice fires change again — the
            // second attempt after a failure is the one that matters.
            event.target.value = '';
            if (file) send(file);
          }}
          className="max-w-[190px] text-[11px] text-on-surface-variant file:mr-2 file:min-h-[44px] file:rounded-lg file:border-0 file:bg-on-surface file:px-3 file:py-2 file:text-[11px] file:font-bold file:text-white"
        />

        {isBusy && (
          <span role="status" className="text-[11px] font-bold text-on-surface-variant">
            Sending…
          </span>
        )}

        {document !== null && !isBusy && (
          <button
            type="button"
            onClick={() => {
              setIsBusy(true);
              removeApplicationDocument(document.id)
                .then(() => onChanged([]))
                .catch((cause: unknown) =>
                  setFailure(cause instanceof Error ? cause.message : 'Could not remove that.'),
                )
                .finally(() => setIsBusy(false));
            }}
            className="min-h-[44px] text-[11px] font-bold text-on-surface-variant underline"
          >
            Remove
          </button>
        )}
      </div>
    </li>
  );
}
