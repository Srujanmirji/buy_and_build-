import type { ListingPhoto, ListingPhotoTag, OwnListingPhoto } from '@buybuild/contracts/types';
import { photoHold, type PhotoStatus } from '@buybuild/utils/listing-form/post-photos';
import type { UploadOptions } from '../../../lib/upload.ts';
import { postingFailureMessage } from './postingErrors.ts';
import { mediaRefusal } from './postErrors.ts';
import { uploadFailure, type PhotoFailure } from './photoTile.ts';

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
  list: (listingId: string) => Promise<readonly Pick<OwnListingPhoto, 'id' | 'url' | 'kind' | 'tag' | 'isCover'>[]>;
  update: (listingId: string, photoId: string, patch: { isCover?: true; tag?: ListingPhotoTag | null }) => Promise<unknown>;
  remove: (listingId: string, photoId: string) => Promise<unknown>;
}

export interface PhotoQueueState {
  items: readonly QueuedPhoto[];
  /** Photos with a remove or cover request on its way; their buttons wait. */
  busy: ReadonlySet<string>;
}

export interface PhotoQueueListener {
  onChange: (state: PhotoQueueState) => void;
  onProblem: (message: string) => void;
}

/** Hold the step until a saved draft's photos have been read. */
export const PHOTO_LOADING_HOLD = 'The photos already on this listing are still loading.';
export const PHOTO_LOAD_HOLD = 'The photos already on this listing did not load. Load them again to go on.';
export const CANCEL_CHECK_HOLD = 'Checking whether the photo you cancelled was already sent. This takes a few seconds.';
export const VIDEO_PREPARING_HOLD = 'Your video is still being prepared. Continue once it is added.';

/** Why the step cannot be left yet: the photos' own reason first, then a video the phone is still converting. */
export const mediaHold = (photosHold: string, isVideoPreparing: boolean): string =>
  photosHold || (isVideoPreparing ? VIDEO_PREPARING_HOLD : '');

const reason = postingFailureMessage;
/** Waits between looks at the draft after a late Cancel: storing a big photo can take a while. */
const SETTLE_MS = [2000, 3000, 5000, 5000];
/** Android can miss the last progress report, so half and up may be all of it (lib/upload.ts). */
const MAY_HAVE_ARRIVED = 50;

export type PhotoQueue = ReturnType<typeof createPhotoQueue>;

export function createPhotoQueue(api: PhotoApi, listener: PhotoQueueListener, settleMs = SETTLE_MS) {
  let items: readonly QueuedPhoto[] = [];
  let busy: ReadonlySet<string> = new Set();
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
  /** A cancelled photo may still turn up on the draft. */
  let isSettling = false;

  const emit = () => listener.onChange({ items, busy });
  const change = (next: (list: readonly QueuedPhoto[]) => readonly QueuedPhoto[]) => {
    items = next(items);
    emit();
  };
  const patch = (id: string, fields: Partial<QueuedPhoto>) =>
    change((list) => list.map((item) => (item.id === id ? { ...item, ...fields } : item)));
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

  /**
   * Cancelling only stops the phone waiting: the photo may be stored already. The
   * draft is asked, and whatever is there is shown again, never hidden.
   */
  const showIfStored = async (draftId: string, cancelled: QueuedPhoto) => {
    const started = generation;
    for (const wait of settleMs) {
      await new Promise((resolve) => setTimeout(resolve, wait));
      const media = await api.list(draftId).catch(() => []);
      // Until the draft's own photos are read, one of them would look new.
      if (started !== generation || loadState !== 'done') return;
      const stored = media.filter(
        ({ id, kind }) => kind === cancelled.kind && !removed.has(id) && !items.some((photo) => photo.serverId === id),
      );
      if (stored.length === 0) continue;
      cover = media.find((item) => item.isCover)?.id ?? cover;
      change((list) => [
        ...list,
        ...stored.map(({ id, url, tag }) => ({
          ...cancelled,
          id,
          url,
          tag,
          uri: null,
          serverId: id,
          status: 'uploaded' as const,
        })),
      ]);
      listener.onProblem('That photo was already sent. Remove it if you do not want it.');
      await keepCover(draftId);
      return;
    }
  };

  const uploadWaiting = async (draftId: string) => {
    const started = generation;
    for (;;) {
      if (started !== generation) return;
      const item = items.find((photo) => photo.status === 'waiting');
      if (!item?.uri) return;
      patch(item.id, { status: 'uploading', progress: 0 });
      const controller = new AbortController();
      sending.set(item.id, controller);
      let sent = 0;
      const onProgress = (fraction: number) => {
        const progress = Math.floor(fraction * 100);
        sent = progress;
        if (find(item.id) && find(item.id)?.progress !== progress) patch(item.id, { progress });
      };
      let uploaded: Pick<ListingPhoto, 'id' | 'isCover' | 'tag'>;
      try {
        uploaded = await api.upload(draftId, { uri: item.uri, mimeType: item.mimeType }, {
          kind: item.kind,
          tag: item.tag,
          signal: controller.signal,
          onProgress,
        });
      } catch (cause) {
        if (started === generation) {
          patch(item.id, { status: 'failed', failure: uploadFailure(cause) });
          // A full storage quota or an oversize photo fails the same way every time: say why, once.
          const why = mediaRefusal(cause);
          if (why) listener.onProblem(why);
          if (controller.signal.aborted && sent >= MAY_HAVE_ARRIVED) {
            isSettling = true;
            emit();
            await showIfStored(draftId, item);
            isSettling = false;
            emit();
          }
        }
        continue;
      }
      // The draft was replaced meanwhile: this copy went with the old one, and the photo waits again.
      if (started !== generation) return;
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

  const queue = {
    state: (): PhotoQueueState => ({ items, busy }),
    listing: () => listingId,
    /** False until a saved draft's photos are read; reload() tries again. */
    loaded: () => loadState === 'done',

    /** Picked files, checked already, go to the end of the line. */
    add(files: readonly PickedFile[], kind: PhotoKind) {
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
      patch(id, { status: 'waiting', failure: undefined });
      return drain();
    },

    /** Takes it off the draft (or just off the list if it never arrived). False, with the reason said, if that failed. */
    async remove(id: string): Promise<boolean> {
      const photo = find(id);
      if (!photo) return false;
      // Stopped while there is still something to stop. Once all of it has been sent the server
      // may keep it, so it is left to arrive and then taken off.
      if (photo.status === 'uploading' && (photo.progress ?? 0) < 100) sending.get(id)?.abort();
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
      await keepCover(draftId);
      return true;
    },

    /** Moves a photo first; once it is on the server, the server's cover too. A floor plan never is. */
    async makeCover(id: string): Promise<boolean> {
      const photo = find(id);
      if (!photo || photo.kind !== 'photo') return false;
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
        const media = await api.list(draftId);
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
      loadState = 'done';
      listingId = draftId;
      const lost = items.filter((item) => !item.uri).length;
      change((list) =>
        list.filter((item) => item.uri).map((item) => ({ ...item, serverId: null, status: 'waiting' as const, failure: undefined })),
      );
      void drain();
      return lost;
    },

    drain,
    /** Why the step cannot be left yet, or '' once every photo and plan is on the draft. */
    hold: (): string => {
      if (loadState !== 'done') return loadState === 'loading' ? PHOTO_LOADING_HOLD : PHOTO_LOAD_HOLD;
      return photoHold(items) || (isSettling ? CANCEL_CHECK_HOLD : '');
    },
  };
  return queue;
}
