import { useId, useState } from 'react';
import type { OwnProject } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { photoAt } from '../../../../shared/lib/photo-size';

const ACCEPTED = 'image/jpeg,image/png,image/webp';
const MAX_BYTES = 8 * 1024 * 1024;

/**
 * Photos and floor plans, uploaded one at a time as the API takes them. The
 * first photo is the cover. Location data is stripped by the server.
 */
export function ProjectMediaManager({
  media,
  isLocked,
  onUpload,
  onRemove,
}: {
  media: OwnProject['media'];
  isLocked: boolean;
  onUpload: (kind: 'photo' | 'floor_plan', file: File) => Promise<void>;
  onRemove: (mediaId: string) => Promise<void>;
}) {
  const [note, setNote] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const run = async (work: () => Promise<void>, done: string) => {
    setIsBusy(true);
    setNote('');
    try {
      await work();
      setNote(done);
    } catch (cause) {
      setNote(cause instanceof Error ? cause.message : 'Something went wrong.');
    } finally {
      setIsBusy(false);
    }
  };

  const upload = async (kind: 'photo' | 'floor_plan', files: FileList | null) => {
    for (const file of Array.from(files ?? [])) {
      if (file.size > MAX_BYTES) {
        setNote(`${file.name} is over 8MB. Choose a smaller image.`);
        return;
      }
      await run(() => onUpload(kind, file), 'Uploaded.');
    }
  };

  return (
    <section className="p-5 rounded-2xl bg-white border border-slate-200 space-y-4" aria-labelledby="media-title">
      <div>
        <h2 id="media-title" className="font-heading font-black text-lg text-slate-900">
          Photos and floor plans
        </h2>
        <p className="text-xs text-slate-600">JPEG, PNG or WebP, up to 8MB each and 30 in all. The first photo is the cover.</p>
      </div>
      {media.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {media.map((item) => (
            <li key={item.id} className="space-y-1">
              <img src={photoAt(item.url, 480)} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-lg border border-slate-200 object-cover" />
              <p className="text-xs font-bold text-slate-700">
                {item.kind === 'floor_plan' ? 'Floor plan' : item.isCover ? 'Cover photo' : 'Photo'}
              </p>
              {isLocked ? null : (
                <Button variant="ghost" size="sm" className="min-h-11 text-xs" disabled={isBusy} onClick={() => void run(() => onRemove(item.id), 'Removed.')}>
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-700">No images yet. A project needs at least one photo to go for review.</p>
      )}
      {isLocked ? null : (
        <div className="flex flex-wrap gap-3">
          <UploadButton label="Add photos" disabled={isBusy} onFiles={(files) => void upload('photo', files)} />
          <UploadButton label="Add floor plans" disabled={isBusy} onFiles={(files) => void upload('floor_plan', files)} />
        </div>
      )}
      {note ? (
        <p role="status" className="text-xs font-bold text-slate-700">
          {isBusy ? 'Uploading…' : note}
        </p>
      ) : null}
    </section>
  );
}

function UploadButton({ label, disabled, onFiles }: { label: string; disabled: boolean; onFiles: (files: FileList | null) => void }) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-slate-500 px-4 text-xs font-black text-slate-900 focus-within:ring-2 focus-within:ring-amber-500 has-[:disabled]:cursor-wait has-[:disabled]:opacity-60"
    >
      {label}
      <input
        id={id}
        type="file"
        accept={ACCEPTED}
        multiple
        className="sr-only"
        disabled={disabled}
        onChange={(event) => {
          onFiles(event.target.files);
          event.target.value = '';
        }}
      />
    </label>
  );
}
