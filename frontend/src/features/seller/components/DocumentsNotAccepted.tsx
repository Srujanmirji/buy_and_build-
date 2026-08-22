interface DocumentsNotAcceptedProps {
  /** What we will ask for, so the applicant can have it ready. */
  documents: string[];
}

/**
 * Says plainly that documents cannot be uploaded yet.
 *
 * The wizard used to show drag-and-drop boxes that produced "✓ Upload
 * Complete" and a green tick without the file ever leaving the browser — the
 * handler was called `handleSimulateUpload`. A seller uploaded their Aadhaar,
 * saw it succeed, and nothing was transmitted or stored anywhere.
 *
 * Telling someone their identity document is safely uploaded when it was
 * discarded is worse than not offering the upload at all, so the upload is not
 * offered. Listing what will be asked for still lets them prepare.
 *
 * This goes when there is somewhere to put a file — see item 2 in TASKS.md.
 */
export function DocumentsNotAccepted({ documents }: DocumentsNotAcceptedProps) {
  return (
    <div className="p-5 bg-amber-50 rounded-xl border border-amber-200 space-y-2">
      <h3 className="font-heading font-bold text-sm text-amber-900">
        Documents are collected separately
      </h3>
      <p className="text-xs text-amber-900/90 leading-relaxed">
        We are not accepting uploads through this form yet. Submit the rest of your application
        and our team will contact you to collect these directly.
      </p>

      <ul className="text-xs text-amber-900/90 font-semibold list-disc pl-5 space-y-0.5">
        {documents.map((document) => (
          <li key={document}>{document}</li>
        ))}
      </ul>

      <p className="text-[11px] text-amber-800/80">
        Keep clear scans ready — PDF, JPG or PNG.
      </p>
    </div>
  );
}
