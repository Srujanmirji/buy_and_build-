import type { ListingPhoto, ListingPhotoTag, OwnListingPhoto } from '@buybuild/contracts/types';
import { photoHold, type PhotoStatus } from '@buybuild/utils/listing-form/post-photos';
import { isGatewayAnswer, type UploadOptions } from '../../../lib/upload.ts';
import { postingFailureMessage } from './postingErrors.ts';
import { mediaRefusal } from './postErrors.ts';
import { canRetryPhoto, uploadFailure, type PhotoFailure } from './photoTile.ts';

/**
 * Photos and floor plans sent to the server draft as soon as they are picked,
 * one at a time in the order picked, so another device (or the website) sees
 * them. The owner's first photo is the cover: whenever it is on the server and
 * is not the server's cover yet, it is made so. A floor plan is never the
 * cover. The app's copy of the website's use-draft-photos, kept free of React
 * so it is tested without a phone.
 */

export type PhotoKind = ListingPhoto['kind'];

export interface QueuedPhoto {
  /** The app's own key; stable across the upload. */
  id: string;
  /** The picked file, or null for one loaded from the server: there is nothing to send again. */
  uri: string | null;
  /** The picked file of one found on the draft and drawn from there: it goes up again if the draft is replaced. */
  file?: string;
  /** The server's address for one loaded from it, else the picked file. */
  url: string;
  mimeType: string;
  kind: PhotoKind;
  tag: ListingPhotoTag | null;
  /** The server's id once it is on the draft. */
  serverId: string | null;
  status: PhotoStatus;
  /** Percentage sent while uploading. */
  progress?: number;
  /** Why the last upload failed; gone once it is sent again. */
  failure?: PhotoFailure;
}

export interface PickedFile {
  uri: string;
  mimeType: string;
}

/** The photo endpoints, injected so tests need no server. */
export interface PhotoApi {
  upload: (
    listingId: string,
    photo: PickedFile,
    options: { kind: PhotoKind; tag: ListingPhotoTag | null } & UploadOptions,
  ) => Promise<Pick<ListingPhoto, 'id' | 'isCover' | 'tag'>>;
  /** What the listing holds, and what our team took off it, with the reason. */
  list: (
    listingId: string,
  ) => Promise<readonly (Pick<OwnListingPhoto, 'id' | 'url' | 'kind' | 'tag' | 'isCover'> & Partial<Pick<OwnListingPhoto, 'removedReason'>>)[]>;
  update: (listingId: string, photoId: string, patch: { isCover?: true; tag?: ListingPhotoTag | null }) => Promise<unknown>;
  remove: (listingId: string, photoId: string) => Promise<unknown>;
}

/** One our team removed: only said, never in the queue, a count or the cover. */
export interface TakenDownPhoto {
  id: string;
  kind: PhotoKind;
  reason: string;
}

/** "Photo: It shows a phone number", a line for each. */
export const takenDownLines = (photos: readonly TakenDownPhoto[]): string =>
  photos.map(({ kind, reason }) => `${kind === 'photo' ? 'Photo' : 'Floor plan'}: ${reason}`).join('\n');

export interface PhotoQueueState {
  items: readonly QueuedPhoto[];
  /** Photos with a remove or cover request on its way; their buttons wait. */
  busy: ReadonlySet<string>;
  takenDown: readonly TakenDownPhoto[];
}

export interface PhotoQueueListener {
  onChange: (state: PhotoQueueState) => void;
  /** Empty once the last message no longer stands. */
  onProblem: (message: string) => void;
}

/** Hold the step until a saved draft's photos have been read. */
export const PHOTO_LOADING_HOLD = 'The photos already on this listing are still loading.';
export const PHOTO_LOAD_HOLD = 'The photos already on this listing did not load. Check your connection and try again.';
/** What Add answered, without the reason that ended when the listing's photos were read. */
export const standingNote = (note: string, isLoaded: boolean): string =>
  isLoaded && (note === PHOTO_LOADING_HOLD || note === PHOTO_LOAD_HOLD) ? '' : note;
export const CANCEL_CHECK_HOLD = 'Checking whether the photo you cancelled was already sent. This takes a few seconds.';
export const VIDEO_PREPARING_HOLD = 'Your video is still being prepared. Continue once it is added.';

/** Why the step cannot be left yet: the photos' own reason first, then a video the phone is still converting. */
export const mediaHold = (photosHold: string, isVideoPreparing: boolean): string =>
  photosHold || (isVideoPreparing ? VIDEO_PREPARING_HOLD : '');

const reason = postingFailureMessage;
type Listed = Awaited<ReturnType<PhotoApi['list']>>[number];
/** A tile for what the draft holds, drawn from the server so it shows what is really there. */
const asStored = (base: QueuedPhoto, { id, url, tag }: Listed): QueuedPhoto => ({
  ...base,
  url,
  tag,
  uri: null,
  serverId: id,
  status: 'uploaded',
  progress: undefined,
  failure: undefined,
});
/** Waits between looks at the draft after a late Cancel: storing a big photo can take a while. */
const SETTLE_MS = [2000, 3000, 5000, 5000];
/** Android can miss the last progress report, so half and up may be all of it (lib/upload.ts). */
const MAY_HAVE_ARRIVED = 50;

export type PhotoQueue = ReturnType<typeof createPhotoQueue>;

export function createPhotoQueue(api: PhotoApi, listener: PhotoQueueListener, settleMs = SETTLE_MS) {
  let items: readonly QueuedPhoto[] = [];
  let busy: ReadonlySet<string> = new Set();
  let takenDown: readonly TakenDownPhoto[] = [];
  let listingId = '';
  /** Whether the draft's own photos have been read; a new or replaced draft has none to read. */
  let loadState: 'loading' | 'failed' | 'done' = 'done';
  /** The server's cover as far as the app knows; null when unknown. */
  let cover: string | null = null;
  /** Bumped when the draft is replaced: uploads started before then are stale. */
  let generation = 0;
  let running: Promise<void> = Promise.resolve();
  let lastKey = 0;
  /** What stops each upload on its way, by the photo's id. */
  const sending = new Map<string, AbortController>();
  /** Server photos taken off here: a list read just before must not bring one back. */
  const removed = new Set<string>();
  /** How many removed photos may still turn up on the draft. */
  let settling = 0;
  /** The photo of each kind removed last: one look at the draft answers for those removed before it. */
  const lastRemoved = new Map<PhotoKind, string>();
  /** Uploads that may have arrived but got no answer, by the photo's id, as sent. Kept until the photo is up, or a removed one is found. */
  const unanswered = new Map<string, Pick<QueuedPhoto, 'kind' | 'tag'>>();

  const emit = () => listener.onChange({ items, busy, takenDown });
  const change = (next: (list: readonly QueuedPhoto[]) => readonly QueuedPhoto[]) => {
    items = next(items);
    emit();
  };
  const patch = (id: string, fields: Partial<QueuedPhoto>) =>
    change((list) => list.map((item) => (item.id === id ? { ...item, ...fields } : item)));
  /** What is still on the draft. */
  const listLive = async (draftId: string): Promise<readonly Listed[]> => {
    const started = generation;
    const media = await api.list(draftId);
    if (started === generation) {
      takenDown = media.flatMap(({ id, kind, removedReason }) => (removedReason == null ? [] : [{ id, kind, reason: removedReason }]));
    }
    return media.filter((item) => item.removedReason == null);
  };
  const find = (id: string) => items.find((item) => item.id === id);

  /** Cover requests go one at a time, so the server ends on the one asked for last. */
  let coverTurn: Promise<unknown> = Promise.resolve();
  /** Neither task below rejects: each says its own problem. */
  const inCoverOrder = <T>(task: () => Promise<T>): Promise<T> => {
    const run = coverTurn.then(task);
    coverTurn = run;
    return run;
  };

  const keepCover = (draftId: string) => inCoverOrder(async () => {
    const first = items.find((item) => item.kind === 'photo');
    if (!first?.serverId || first.status !== 'uploaded' || first.serverId === cover) return;
    try {
      await api.update(draftId, first.serverId, { isCover: true });
      cover = first.serverId;
    } catch (cause) {
      listener.onProblem(reason(cause, 'Could not make that the cover photo.'));
    }
  });

  /** Saves a tag already shown; puts the old one back, and says so, if the server refuses. */
  const sendTag = async (draftId: string, photo: QueuedPhoto, serverId: string, previous: ListingPhotoTag | null) => {
    try {
      await api.update(draftId, serverId, { tag: photo.tag });
    } catch (cause) {
      change((list) => list.map((item) => (item.id === photo.id && item.tag === photo.tag ? { ...item, tag: previous } : item)));
      listener.onProblem(reason(cause, 'Could not save what this photo shows.'));
    }
  };

  /** What the draft holds of this kind that no tile here stands for. */
  const unknownStored = (media: readonly Listed[], kind: PhotoKind) =>
    media.filter(({ id, kind: its }) => its === kind && !removed.has(id) && !items.some((photo) => photo.serverId === id));

  const showStored = (like: QueuedPhoto, media: readonly Listed[], stored: readonly Listed[]) => {
    cover = media.find((item) => item.isCover)?.id ?? cover;
    change((list) => [...list, ...stored.map((record) => asStored({ ...like, id: record.id }, record))]);
  };

  /**
   * Removing only stops the phone waiting: the photo may be stored already. The
   * draft is asked, and whatever is there is shown again, never hidden.
   */
  const showIfStored = async (draftId: string, cancelled: QueuedPhoto) => {
    const started = generation;
    for (const wait of settleMs) {
      await new Promise((resolve) => setTimeout(resolve, wait));
      const media = await listLive(draftId).catch(() => []);
      // Until the draft's own photos are read, one of them would look new.
      if (started !== generation || loadState !== 'done') return;
      const stored = unknownStored(media, cancelled.kind);
      if (stored.length === 0) continue;
      unanswered.delete(cancelled.id);
      showStored(cancelled, media, stored);
      listener.onProblem('That photo was already sent. Remove it if you do not want it.');
      await keepCover(draftId);
      return;
    }
  };

  /** Holds the step until the draft has been asked about a removed photo; after `turn`, so no upload is on its way. */
  const settleRemoved = async (draftId: string, photo: QueuedPhoto, turn?: Promise<void>) => {
    const started = generation;
    settling += 1;
    lastRemoved.set(photo.kind, photo.id);
    emit();
    await turn;
    if (started === generation && lastRemoved.get(photo.kind) === photo.id) await showIfStored(draftId, photo);
    settling -= 1;
    emit();
  };

  /**
   * Before a photo whose answer was lost goes again, the draft is asked. It is
   * taken as stored only if exactly one unknown photo there can be it; otherwise
   * it is sent again and the unknown ones are shown too. True when nothing is
   * left to send now.
   */
  const settleUnanswered = async (draftId: string, id: string): Promise<boolean> => {
    const started = generation;
    let media: readonly Listed[];
    try {
      media = await listLive(draftId);
    } catch (cause) {
      if (started === generation) patch(id, { status: 'failed', failure: uploadFailure(cause) });
      return true;
    }
    const photo = find(id);
    if (started !== generation || !photo) return true;
    if (loadState !== 'done') return false;
    const sentTag = unanswered.get(id)?.tag;
    const stored = unknownStored(media, photo.kind);
    const [only] = stored;
    const isRival = [...unanswered].some(([other, { kind, tag }]) => other !== id && kind === photo.kind && tag === sentTag);
    if (!only || stored.length > 1 || only.tag !== sentTag || isRival) {
      if (only) {
        showStored(photo, media, stored);
        listener.onProblem('Some photos were already on this listing. Remove any you do not want.');
      }
      return false;
    }
    unanswered.delete(id);
    cover = media.find((item) => item.isCover)?.id ?? cover;
    patch(id, { ...asStored(photo, only), tag: photo.tag, file: photo.uri ?? undefined });
    // Tagged again since it was sent.
    if (photo.tag !== only.tag) await sendTag(draftId, photo, only.id, only.tag);
    await keepCover(draftId);
    return true;
  };

  const uploadWaiting = async (draftId: string) => {
    const started = generation;
    for (;;) {
      if (started !== generation) return;
      const item = items.find((photo) => photo.status === 'waiting');
      if (!item?.uri) return;
      patch(item.id, { status: 'uploading', progress: 0 });
      if (unanswered.has(item.id)) {
        if (await settleUnanswered(draftId, item.id)) continue;
        // Replaced or removed while the draft was being read.
        if (started !== generation || !find(item.id)) continue;
      }
      const controller = new AbortController();
      sending.set(item.id, controller);
      let sent = 0;
      const onProgress = (fraction: number) => {
        const progress = Math.floor(fraction * 100);
        sent = progress;
        if (find(item.id) && find(item.id)?.progress !== progress) patch(item.id, { progress });
      };
      let uploaded: Pick<ListingPhoto, 'id' | 'isCover' | 'tag'>;
      const tag = find(item.id)?.tag ?? null;
      try {
        uploaded = await api.upload(draftId, { uri: item.uri, mimeType: item.mimeType }, {
          kind: item.kind,
          tag,
          signal: controller.signal,
          onProgress,
        }).finally(() => sending.delete(item.id));
      } catch (cause) {
        if (started === generation) {
          // No answer from the server itself (its refusal carries a status), after enough was sent for it to be stored.
          const hasAnswer = typeof (cause as { status?: unknown }).status === 'number' && !isGatewayAnswer(cause);
          if (!hasAnswer && sent >= MAY_HAVE_ARRIVED) unanswered.set(item.id, { kind: item.kind, tag });
          patch(item.id, { status: 'failed', failure: uploadFailure(cause) });
          // A full storage quota or an oversize photo fails the same way every time: say why, once.
          const why = mediaRefusal(cause);
          if (why) listener.onProblem(why);
          // Removed while it was on its way.
          if (!find(item.id) && unanswered.has(item.id)) await settleRemoved(draftId, item);
        }
        continue;
      }
      // The draft was replaced meanwhile: this copy went with the old one, and the photo waits again.
      if (started !== generation) return;
      unanswered.delete(item.id);
      const now = find(item.id);
      if (!now) {
        // Removed while it was on its way.
        await api.remove(draftId, uploaded.id).catch(() => undefined);
        continue;
      }
      // A draft list read while it was on its way may show it already: keep only this copy.
      change((list) =>
        list
          .filter((photo) => photo.id === item.id || photo.serverId !== uploaded.id)
          .map((photo) => (photo.id === item.id ? { ...photo, status: 'uploaded' as const, serverId: uploaded.id } : photo)),
      );
      if (uploaded.isCover) cover = uploaded.id;
      // Tagged again while it was on its way.
      if (now.tag !== uploaded.tag) await sendTag(draftId, now, uploaded.id, uploaded.tag);
      await keepCover(draftId);
    }
  };

  /** Sends whatever is waiting; resolves when nothing is left on its way. */
  const drain = (): Promise<void> => {
    if (!listingId) return running;
    const draftId = listingId;
    running = running.then(() => uploadWaiting(draftId));
    return running;
  };

  const whileBusy = async (id: string, work: () => Promise<boolean>) => {
    busy = new Set(busy).add(id);
    emit();
    try {
      return await work();
    } finally {
      const next = new Set(busy);
      next.delete(id);
      busy = next;
      emit();
    }
  };

  /** The person is changing the photos, so the last message is old. Not reading the draft's photos still stands. */
  const clearProblem = () => {
    if (loadState !== 'failed') listener.onProblem('');
  };

  const queue = {
    state: (): PhotoQueueState => ({ items, busy, takenDown }),
    listing: () => listingId,
    /** False until a saved draft's photos are read; reload() tries again. */
    loaded: () => loadState === 'done',

    /** Picked files, checked already, go to the end of the line. */
    add(files: readonly PickedFile[], kind: PhotoKind) {
      clearProblem();
      change((list) => [
        ...list,
        ...files.map((file) => {
          lastKey += 1;
          return {
            id: `picked-${lastKey}`,
            uri: file.uri,
            url: file.uri,
            mimeType: file.mimeType,
            kind,
            tag: null,
            serverId: null,
            status: 'waiting' as const,
          };
        }),
      ]);
      return drain();
    },

    /** Only this photo goes again; the rest are where they were. */
    retry(id: string) {
      if (find(id)?.status !== 'failed') return running;
      clearProblem();
      patch(id, { status: 'waiting', failure: undefined });
      return drain();
    },

    /** Takes it off the draft (or just off the list if it never arrived). False, with the reason said, if that failed. */
    async remove(id: string): Promise<boolean> {
      const photo = find(id);
      if (!photo) return false;
      clearProblem();
      // Stopped while there is still something to stop. Once all of it has been sent the server
      // may keep it, so it is left to arrive and then taken off.
      if (photo.status === 'uploading' && (photo.progress ?? 0) < 100) sending.get(id)?.abort();
      const isSending = sending.has(id);
      const serverId = photo.status === 'uploaded' ? photo.serverId : null;
      const draftId = listingId;
      const isRemoved =
        !serverId ||
        (await whileBusy(id, async () => {
          try {
            await api.remove(draftId, serverId);
            removed.add(serverId);
            if (cover === serverId) cover = null;
            return true;
          } catch (cause) {
            listener.onProblem(reason(cause, 'Could not remove that photo.'));
            return false;
          }
        }));
      if (!isRemoved) return false;
      change((list) => list.filter((item) => item.id !== id));
      // One on its way is asked about when it ends.
      if (!isSending && unanswered.has(id)) running = settleRemoved(draftId, photo, running);
      await keepCover(draftId);
      return true;
    },

    /** Moves a photo first; once it is on the server, the server's cover too. A floor plan never is. */
    async makeCover(id: string): Promise<boolean> {
      const photo = find(id);
      if (!photo || photo.kind !== 'photo') return false;
      clearProblem();
      const moveFirst = () =>
        change((list) => {
          const moved = list.find((item) => item.id === id);
          return moved ? [moved, ...list.filter((item) => item.id !== id)] : list;
        });
      const serverId = photo.status === 'uploaded' ? photo.serverId : null;
      const draftId = listingId;
      if (!serverId) {
        moveFirst();
        return true;
      }
      // Moved inside the turn, so a queued keepCover reads the new first photo.
      return whileBusy(id, () =>
        inCoverOrder(async () => {
          try {
            await api.update(draftId, serverId, { isCover: true });
            cover = serverId;
            moveFirst();
            return true;
          } catch (cause) {
            listener.onProblem(reason(cause, 'Could not make that the cover photo.'));
            return false;
          }
        }),
      );
    },

    /** Shown at once; saved now if it is on the server, else sent with the upload. Floor plans carry no tag. */
    setTag(id: string, tag: ListingPhotoTag | null): Promise<void> {
      const photo = find(id);
      if (!photo || photo.kind !== 'photo') return Promise.resolve();
      clearProblem();
      patch(id, { tag });
      if (photo.status !== 'uploaded' || !photo.serverId) return Promise.resolve();
      return sendTag(listingId, { ...photo, tag }, photo.serverId, photo.tag);
    },

    /** What a saved draft already holds, kept ahead of anything picked here that is not on it. */
    async load(draftId: string): Promise<void> {
      listingId = draftId;
      loadState = 'loading';
      emit();
      const started = generation;
      try {
        const media = await listLive(draftId);
        if (started !== generation) return;
        const onServer = new Set(media.map((item) => item.id));
        cover = media.find((item) => item.isCover)?.id ?? null;
        change((list) => [
          ...media.map((item) => ({
            id: item.id,
            uri: null,
            url: item.url,
            mimeType: '',
            kind: item.kind,
            tag: item.tag,
            serverId: item.id,
            status: 'uploaded' as const,
          })),
          // Picked here and still to send, or sent after the list above was read.
          ...list.filter((item) => item.uri && (item.serverId === null || !onServer.has(item.serverId))),
        ]);
        loadState = 'done';
        emit();
      } catch (cause) {
        if (started !== generation) return;
        loadState = 'failed';
        emit();
        listener.onProblem(reason(cause, 'Could not load the photos already on this listing.'));
      }
      await drain();
    },

    /** Reads the draft's photos again after that failed. */
    reload: (): Promise<void> => queue.load(listingId),

    /**
     * The draft was replaced by a new one: photos picked here go up again;
     * ones only on the old draft are gone with it. Returns how many were lost.
     */
    restart(draftId: string): number {
      generation += 1;
      cover = null;
      takenDown = [];
      unanswered.clear();
      loadState = 'done';
      listingId = draftId;
      const before = items.length;
      change((list) =>
        list.flatMap((item) => {
          const uri = item.uri ?? item.file;
          return uri ? [{ ...item, uri, url: uri, file: undefined, serverId: null, status: 'waiting' as const, failure: undefined }] : [];
        }),
      );
      const lost = before - items.length;
      void drain();
      return lost;
    },

    drain,
    /** Why the step cannot be left yet, or '' once every photo and plan is on the draft. */
    hold: (): string => {
      if (loadState !== 'done') return loadState === 'loading' ? PHOTO_LOADING_HOLD : PHOTO_LOAD_HOLD;
      return photoHold(items, canRetryPhoto) || (settling > 0 ? CANCEL_CHECK_HOLD : '');
    },
  };
  return queue;
}
