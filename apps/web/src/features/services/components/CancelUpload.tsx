export function CancelUpload({ onCancel }: { onCancel: () => void }) {
  return (
    <button
      type="button"
      onClick={onCancel}
      className="min-h-11 text-sm font-bold text-on-surface-variant underline"
    >
      Cancel upload
    </button>
  );
}
