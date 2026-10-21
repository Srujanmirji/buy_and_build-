import React, { useState } from 'react';
import type { DocumentUploadMeta } from '../../types';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';

interface DocumentUploadCardProps {
  label: string;
  description?: string;
  accept?: string;
  documentMeta?: DocumentUploadMeta;
  onUploadSuccess: (meta: DocumentUploadMeta) => void;
  onRemove: () => void;
}

/**
 * Not an upload. Nothing leaves the browser.
 *
 * ponytail: only the property listing form still uses this card, for the
 * owner authorization letter — the agent KYC wizard moved to real uploads.
 * Point it at storage when listing authorization documents get a table.
 */
function simulateUpload(fileName: string, fileSizeBytes: number): Promise<DocumentUploadMeta> {
  if (fileSizeBytes > 10 * 1024 * 1024) {
    return Promise.reject(new Error('File exceeds maximum size limit of 10 MB'));
  }
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        fileId: `doc_${Math.floor(100000 + Math.random() * 900000)}`,
        fileName,
        fileSize: `${(fileSizeBytes / (1024 * 1024)).toFixed(1)} MB`,
        uploadedAt: new Date().toISOString(),
        status: 'uploaded',
      });
    }, 700);
  });
}

export const DocumentUploadCard: React.FC<DocumentUploadCardProps> = ({
  label,
  description = 'PDF, JPG or PNG up to 10MB',
  accept = '.pdf,.png,.jpg,.jpeg',
  documentMeta,
  onUploadSuccess,
  onRemove,
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleFileSelected = async (file: File) => {
    setErrorMessage(null);
    setIsUploading(true);

    try {
      const result = await simulateUpload(file.name, file.size);
      onUploadSuccess(result);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      setErrorMessage(msg);
    } finally {
      setIsUploading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelected(e.target.files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelected(e.dataTransfer.files[0]);
    }
  };

  const isUploaded = documentMeta?.status === 'uploaded' && documentMeta.fileName;

  if (isUploading) {
    return (
      <div className="p-4 rounded-xl border border-amber-300 bg-amber-50/40 text-center space-y-2">
        <div className="w-6 h-6 border-2 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs font-bold text-slate-800">Simulating Document Upload...</p>
        <p className="text-[11px] text-slate-500">Encrypting &amp; verifying file checksum</p>
      </div>
    );
  }

  if (isUploaded) {
    return (
      <div className="p-4 rounded-xl border border-emerald-300 bg-emerald-50/50 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold">
            <MarketplaceIcon name="file" className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-bold text-slate-900 truncate max-w-[200px]">
                {documentMeta.fileName}
              </h4>
              <span className="text-[10px] bg-emerald-200 text-emerald-900 font-bold px-1.5 py-0.5 rounded">
                Uploaded
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              {documentMeta.fileSize || '1.2 MB'} • Verified format
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-[11px] font-bold text-amber-700 hover:text-amber-900 cursor-pointer underline">
            Replace
            <input type="file" accept={accept} onChange={handleInputChange} className="hidden" />
          </label>
          <button
            type="button"
            onClick={onRemove}
            className="text-[11px] font-bold text-rose-600 hover:text-rose-800 cursor-pointer"
          >
            Remove
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-bold text-slate-800">{label}</label>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className={`p-5 rounded-xl border-2 border-dashed transition-all text-center space-y-2 cursor-pointer ${
          isDragOver
            ? 'border-amber-500 bg-amber-50/60'
            : 'border-slate-300 bg-slate-50/50 hover:bg-white hover:border-amber-400'
        }`}
      >
        <MarketplaceIcon name="upload" className="h-7 w-7 shrink-0 mx-auto" />
        <div>
          <p className="text-xs font-bold text-slate-800">
            Drag &amp; Drop document here, or{' '}
            <label className="text-amber-600 hover:underline cursor-pointer">
              Browse File
              <input type="file" accept={accept} onChange={handleInputChange} className="hidden" />
            </label>
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">{description}</p>
        </div>
      </div>

      {errorMessage && (
        <p className="text-[11px] font-bold text-rose-600">
          <MarketplaceIcon name="alert" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
          {errorMessage}
        </p>
      )}
    </div>
  );
};
