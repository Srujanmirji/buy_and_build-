import { useEffect, useRef, useState } from 'react';
import type { ApplicationDocument } from '@buybuild/contracts/types';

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
/** Where the files go — the seller and the agent applications each pass their own. */
export interface DocumentApi {
  list: () => Promise<ApplicationDocument[]>;
  upload: (kind: string, file: File, signal?: AbortSignal) => Promise<ApplicationDocument>;
  remove: (id: string) => Promise<void>;
}

interface DocumentUploadProps {
  /** Which scans this step asks for, in the order the step asks for them. */
  kinds: { kind: string; label: string; hint?: string }[];
  api: DocumentApi;
  /** Scans another step of the same form asks for: still needed, so not listed here as an old upload. */
  askedElsewhere?: readonly string[];
  /** Told whenever the set of stored documents changes. */
  onDocumentsChange?: (documents: ApplicationDocument[]) => void;
}

const ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';
const MAX_BYTES = 8 * 1024 * 1024;
/** How long a cancelled upload is given to show up before the list is read again. */
const SETTLE_MS = 2000;

export function DocumentUpload({
  kinds,
  api,
  askedElsewhere = [],
  onDocumentsChange,
}: DocumentUploadProps) {
  const [documents, setDocuments] = useState<ApplicationDocument[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState('');

  useEffect(() => {
    let isCurrent = true;

    api
      .list()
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
  }, [api]);

  useEffect(() => {
    onDocumentsChange?.(documents);
  }, [documents, onDocumentsChange]);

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
        {kinds.map(({ kind, label, hint }) => (
          <DocumentRow
            key={kind}
            kind={kind}
            label={label}
            hint={hint}
            api={api}
            document={documents.find((d) => d.kind === kind) ?? null}
            onChanged={(next) =>
              setDocuments((current) => [...current.filter((d) => d.kind !== kind), ...next])
            }
          />
        ))}
        {/* Sent before the form stopped asking for it (an Aadhaar card image):
            still stored, so it stays visible and its owner can take it back. */}
        {documents
          .filter((d) => !kinds.some(({ kind }) => kind === d.kind) && !askedElsewhere.includes(d.kind))
          .map((d) => (
            <DocumentRow
              key={d.id}
              kind={d.kind}
              label="An earlier upload, no longer needed"
              api={api}
              document={d}
              isRetired
              onChanged={() => setDocuments((current) => current.filter((c) => c.id !== d.id))}
            />
          ))}
      </ul>
    </div>
  );
}

function DocumentRow({
  kind,
  label,
  hint,
  api,
  document,
  isRetired = false,
  onChanged,
}: {
  kind: string;
  label: string;
  hint?: string;
  api: DocumentApi;
  document: ApplicationDocument | null;
  /** A kind the form no longer asks for: it can be removed, not replaced. */
  isRetired?: boolean;
  onChanged: (next: ApplicationDocument[]) => void;
}) {
  const [isBusy, setIsBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [isSending, setIsSending] = useState(false);
  const sending = useRef<AbortController | null>(null);
  const inputId = `document-${kind}`;
  // "Cancel upload" goes away when pressed, so focus returns to the file input.
  const input = useRef<HTMLInputElement>(null);
  const refocus = useRef(false);
  useEffect(() => {
    if (isBusy || !refocus.current) return;
    refocus.current = false;
    // Only if focus was left nowhere; `document` here is the stored paper.
    if (window.document.activeElement === window.document.body) input.current?.focus();
  }, [isBusy]);

  /**
   * Cancelling only stops the browser waiting: the file may be stored already.
   * So the list is asked, twice if need be, before the row says anything.
   */
  const settle = async () => {
    const stored = async () => (await api.list()).find((d) => d.kind === kind) ?? null;
    const isNew = (row: ApplicationDocument | null) =>
      row !== null && row.uploadedAt !== document?.uploadedAt;
    try {
      let row = await stored();
      if (!isNew(row)) {
        await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
        row = await stored();
      }
      onChanged(row ? [row] : []);
      setFailure(
        isNew(row) ? 'It was already sent. Remove it if you do not want it.' : 'Upload cancelled.',
      );
    } catch {
      setFailure('Check whether it was sent before you try again.');
    }
  };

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
    setIsSending(true);
    setFailure('');
    const controller = new AbortController();
    sending.current = controller;
    api
      .upload(kind, file, controller.signal)
      .then((saved) => onChanged([saved]))
      .catch(async (cause: unknown) => {
        if (controller.signal.aborted) {
          refocus.current = true;
          setIsSending(false);
          await settle();
        } else {
          setFailure(cause instanceof Error ? cause.message : 'Could not upload that.');
        }
      })
      .finally(() => {
        setIsBusy(false);
        setIsSending(false);
      });
  };

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-variant px-3 py-2">
      <div className="min-w-0">
        {isRetired ? (
          <span className="block text-xs font-bold text-on-surface">{label}</span>
        ) : (
          <label htmlFor={inputId} className="block text-xs font-bold text-on-surface">
            {label}
          </label>
        )}
        {hint !== undefined && (
          <span id={`${inputId}-hint`} className="block text-[11px] text-on-surface-variant">
            {hint}
          </span>
        )}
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

      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3">
        {!isRetired && (
          <input
            id={inputId}
            ref={input}
            type="file"
            accept={ACCEPT}
            disabled={isBusy}
            aria-describedby={hint !== undefined ? `${inputId}-hint` : undefined}
            onChange={(event) => {
              const file = event.target.files?.[0];
              // Cleared so choosing the same file twice fires change again — the
              // second attempt after a failure is the one that matters.
              event.target.value = '';
              if (file) send(file);
            }}
            className="w-[190px] min-w-0 max-w-full text-[11px] text-on-surface-variant file:mr-2 file:min-h-[44px] file:rounded-lg file:border-0 file:bg-on-surface file:px-3 file:py-2 file:text-[11px] file:font-bold file:text-white"
          />
        )}

        {isBusy && (
          <span role="status" className="text-[11px] font-bold text-on-surface-variant">
            Sending…
          </span>
        )}

        {isSending && (
          <button
            type="button"
            onClick={() => sending.current?.abort()}
            className="min-h-[44px] text-[11px] font-bold text-on-surface-variant underline"
          >
            Cancel upload
          </button>
        )}

        {document !== null && !isBusy && (
          <button
            type="button"
            onClick={() => {
              if (!window.confirm('Delete this document? It cannot be brought back.')) return;
              setFailure('');
              setIsBusy(true);
              api
                .remove(document.id)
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
