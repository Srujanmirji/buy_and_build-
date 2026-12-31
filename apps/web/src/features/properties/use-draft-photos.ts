import { useCallback, useEffect, useRef, useState } from 'react';
import type { ListingPhoto, ListingPhotoTag } from '@buybuild/contracts/types';
import {
  deleteListingPhoto,
  fetchListingPhotos,
  setListingCover,
  setListingPhotoTag,
  uploadListingPhoto,
} from '../../shared/api/listings.api';
import { refusalOf } from '../../shared/lib/file-refusal';
import { accountHere } from '../../shared/stores/session.store';

/**
 * A photo or floor plan on the post form: picked in this visit (with its file
 * and a local preview), or already on the server draft from an earlier one.
 */
export interface PickedPhoto {
  /** This page's own key; stable across the upload. */
  id: string;
  /** Null for one loaded from the server: there is nothing to send again. */
  file: File | null;
  /** A local preview for a picked file, else the server's address. */
  url: string;
  kind: 'photo' | 'floor_plan';
  tag: ListingPhotoTag | null;
  /** The server's id once it is on the draft. */
  serverId: string | null;
  status: 'waiting' | 'uploading' | 'uploaded' | 'failed';
  /** While failed: why this file can never go up, or null when Retry may work. */
  refusal?: string | null;
}

/** Whether one that failed is offered a Retry. */
export const canRetryPhoto = (photo: PickedPhoto): boolean => !photo.refusal;

const reason = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback);

const revoke = (photo: PickedPhoto) => {
  if (photo.url.startsWith('blob:')) URL.revokeObjectURL(photo.url);
};

/**
 * Photos and floor plans sent to the server draft as soon as they are picked,
 * one at a time in the order picked, so a reload or another device keeps them.
 * The owner's first photo is the cover: whenever it is on the server and is
 * not the server's cover yet, it is made so.
 */
export function useDraftPhotos(listingId: string, onProblem: (message: string) => void) {
  const [items, setItems] = useState<PickedPhoto[]>([]);
  /** Photos with a remove or cover request on its way; their buttons wait. */
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  // Read by the upload loop between awaits, so it always sees the latest list.
  const itemsRef = useRef(items);
  const idRef = useRef(listingId);
  /** The server's cover as far as this page knows; null when unknown. */
  const coverRef = useRef<string | null>(null);
  /** Cover requests go one at a time, so the server ends on the one asked for last. */
  const coverQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  /** Bumped when the draft is replaced or reloaded: uploads started before then are stale. */
  const generationRef = useRef(0);
  const runningRef = useRef<Promise<void>>(Promise.resolve());
  const problemRef = useRef(onProblem);
  problemRef.current = onProblem;

  const change = useCallback((next: (current: PickedPhoto[]) => PickedPhoto[]) => {
    itemsRef.current = next(itemsRef.current);
    setItems(itemsRef.current);
  }, []);

  const patch = useCallback(
    (id: string, fields: Partial<PickedPhoto>) =>
      change((list) => list.map((item) => (item.id === id ? { ...item, ...fields } : item))),
    [change],
  );

  /** Neither task below rejects: each says its own problem. */
  const inCoverOrder = useCallback(<T>(task: () => Promise<T>): Promise<T> => {
    const run = coverQueueRef.current.then(task);
    coverQueueRef.current = run;
    return run;
  }, []);

  const keepCover = useCallback((draftId: string) => inCoverOrder(async () => {
    const first = itemsRef.current.find((item) => item.kind === 'photo');
    if (!first?.serverId || first.status !== 'uploaded' || first.serverId === coverRef.current) return;
    try {
      await setListingCover(draftId, first.serverId);
      coverRef.current = first.serverId;
    } catch (cause) {
      problemRef.current(reason(cause, 'Could not make that the cover photo.'));
    }
  }), [inCoverOrder]);

  /** Saves a tag already shown; puts the old one back, and says so, if the server refuses. */
  const sendTag = useCallback(
    async (draftId: string, photo: PickedPhoto, serverId: string, previous: ListingPhotoTag | null) => {
      try {
        await setListingPhotoTag(draftId, serverId, photo.tag);
      } catch (cause) {
        change((list) =>
          list.map((item) => (item.id === photo.id && item.tag === photo.tag ? { ...item, tag: previous } : item)),
        );
        problemRef.current(reason(cause, 'Could not save what this photo shows.'));
      }
    },
    [change],
  );

  const uploadWaiting = useCallback(
    async (draftId: string, sender: string | null) => {
      const generation = generationRef.current;
      // The draft was replaced, or someone else signed in: what is left is not sent for them.
      const isStale = () => generation !== generationRef.current || accountHere() !== sender;
      for (;;) {
        if (isStale()) return;
        const item = itemsRef.current.find((photo) => photo.status === 'waiting');
        if (!item?.file) return;
        patch(item.id, { status: 'uploading' });
        let uploaded: ListingPhoto;
        try {
          uploaded = await uploadListingPhoto(draftId, item.file, { kind: item.kind, tag: item.tag });
        } catch (cause) {
          if (!isStale()) patch(item.id, { status: 'failed', refusal: refusalOf(cause) });
          continue;
        }
        // The draft was replaced meanwhile: this copy went with the old one, and the photo waits again.
        if (isStale()) return;
        const now = itemsRef.current.find((photo) => photo.id === item.id);
        if (!now) {
          // Removed while it was on its way.
          await deleteListingPhoto(draftId, uploaded.id).catch(() => undefined);
          continue;
        }
        // Already shown from the server (the draft was reloaded while it was on its way): keep that copy.
        const shown = itemsRef.current.find((photo) => photo.serverId === uploaded.id);
        if (shown) {
          revoke(now);
          change((list) => list.filter((photo) => photo.id !== item.id));
          if (now.tag !== shown.tag) {
            patch(shown.id, { tag: now.tag });
            await sendTag(draftId, { ...shown, tag: now.tag }, uploaded.id, shown.tag);
          }
          continue;
        }
        patch(item.id, { status: 'uploaded', serverId: uploaded.id });
        if (uploaded.isCover) coverRef.current = uploaded.id;
        // Tagged again while it was on its way.
        if (now.tag !== uploaded.tag) await sendTag(draftId, now, uploaded.id, uploaded.tag);
        await keepCover(draftId);
      }
    },
    [change, keepCover, patch, sendTag],
  );

  /** Sends whatever is waiting to this draft; resolves when nothing is left on its way. */
  const drain = useCallback(
    (draftId: string) => {
      // Read now, not when its turn comes: by then someone else may be signed in.
      const sender = accountHere();
      runningRef.current = runningRef.current.then(() => uploadWaiting(draftId, sender));
      return runningRef.current;
    },
    [uploadWaiting],
  );

  useEffect(() => {
    idRef.current = listingId;
    if (listingId && items.some((item) => item.status === 'waiting')) void drain(listingId);
  }, [drain, items, listingId]);

  // Previews hold memory until released, so let them go when the page closes.
  useEffect(() => () => itemsRef.current.forEach(revoke), []);

  const add = (files: readonly File[], kind: PickedPhoto['kind']) =>
    change((list) => [
      ...list,
      ...files.map((file) => ({
        id: crypto.randomUUID(),
        file,
        url: URL.createObjectURL(file),
        kind,
        tag: null,
        serverId: null,
        status: 'waiting' as const,
      })),
    ]);

  const retry = (id: string) => patch(id, { status: 'waiting' });

  const whileBusy = async (id: string, work: () => Promise<boolean>) => {
    setBusy((current) => new Set(current).add(id));
    try {
      return await work();
    } finally {
      setBusy((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  };

  /** Takes it off the draft (or just off the page if it never arrived). False, with the reason said, if that failed. */
  const remove = async (id: string): Promise<boolean> => {
    const photo = itemsRef.current.find((item) => item.id === id);
    if (!photo) return false;
    const serverId = photo.status === 'uploaded' ? photo.serverId : null;
    const isRemoved =
      !serverId ||
      (await whileBusy(id, async () => {
        try {
          await deleteListingPhoto(idRef.current, serverId);
          if (coverRef.current === serverId) coverRef.current = null;
          return true;
        } catch (cause) {
          problemRef.current(reason(cause, 'Could not remove that photo.'));
          return false;
        }
      }));
    if (!isRemoved) return false;
    revoke(photo);
    change((list) => list.filter((item) => item.id !== id));
    void keepCover(idRef.current);
    return true;
  };

  /** Moves it first; once it is on the server, the server's cover too. False, with the reason said, if that failed. */
  const makeCover = async (id: string): Promise<boolean> => {
    const photo = itemsRef.current.find((item) => item.id === id);
    if (!photo) return false;
    const moveFirst = () =>
      change((list) => {
        const moved = list.find((item) => item.id === id);
        return moved ? [moved, ...list.filter((item) => item.id !== id)] : list;
      });
    const serverId = photo.status === 'uploaded' ? photo.serverId : null;
    if (!serverId) {
      moveFirst();
      return true;
    }
    // Moved inside the turn, so a queued keepCover reads the new first photo.
    return whileBusy(id, () =>
      inCoverOrder(async () => {
        try {
          await setListingCover(idRef.current, serverId);
          coverRef.current = serverId;
          moveFirst();
          return true;
        } catch (cause) {
          problemRef.current(reason(cause, 'Could not make that the cover photo.'));
          return false;
        }
      }),
    );
  };

  /** Shown at once; saved now if it is on the server, else sent with the upload. */
  const setTag = (id: string, tag: ListingPhotoTag | null) => {
    const photo = itemsRef.current.find((item) => item.id === id);
    if (!photo) return;
    patch(id, { tag });
    if (photo.status === 'uploaded' && photo.serverId) {
      void sendTag(idRef.current, { ...photo, tag }, photo.serverId, photo.tag);
    }
  };

  /** What a saved draft already holds, kept ahead of anything picked here that is not on it. */
  const load = useCallback(
    async (draftId: string) => {
      // Read before the await: by then the page has rendered with the new draft.
      const isOtherDraft = draftId !== idRef.current;
      if (isOtherDraft) {
        // Uploads on their way to the old draft are stale: those photos go up again to this one.
        generationRef.current += 1;
        change((list) =>
          list.map((item) => (item.status === 'uploading' ? { ...item, status: 'waiting' as const } : item)),
        );
      }
      try {
        const media = (await fetchListingPhotos(draftId)).filter((item) => item.removedReason === null);
        const onServer = new Set(media.map((item) => item.id));
        coverRef.current = media.find((item) => item.isCover)?.id ?? null;
        change((list) => {
          // Picked here and still to send, or sent to this draft after the list above was read.
          const kept = list.filter(
            (item) =>
              item.file &&
              (item.serverId === null || (!isOtherDraft && item.status === 'uploaded' && !onServer.has(item.serverId))),
          );
          list.filter((item) => !kept.includes(item)).forEach(revoke);
          return [
            ...media.map((item) => ({
              id: item.id,
              file: null,
              url: item.url,
              kind: item.kind,
              tag: item.tag,
              serverId: item.id,
              status: 'uploaded' as const,
            })),
            ...kept,
          ];
        });
      } catch (cause) {
        problemRef.current(reason(cause, 'Could not load the photos already on this listing. Reload to try again.'));
      }
    },
    [change],
  );

  /**
   * The draft was replaced by a new one: photos picked here go up again;
   * ones only on the old draft are gone with it. Returns how many were lost.
   */
  const restart = () => {
    generationRef.current += 1;
    coverRef.current = null;
    const lost = itemsRef.current.filter((item) => !item.file);
    lost.forEach(revoke);
    change((list) =>
      list
        .filter((item) => item.file)
        .map((item) => ({ ...item, serverId: null, status: 'waiting' as const })),
    );
    return lost.length;
  };

  const photos = items.filter((item) => item.kind === 'photo');
  const floorPlans = items.filter((item) => item.kind === 'floor_plan');
  return {
    photos,
    floorPlans,
    busy,
    // Waiting with no draft yet is not uploading: Continue starts the draft and sends them.
    isUploading: items.some((item) => item.status === 'uploading' || (item.status === 'waiting' && listingId !== '')),
    failedCount: items.filter((item) => item.status === 'failed').length,
    /** Read after awaiting drain, before React has rendered the result. */
    current: () => itemsRef.current,
    add,
    retry,
    remove,
    makeCover,
    setTag,
    load,
    restart,
    drain,
  };
}

export type DraftPhotos = ReturnType<typeof useDraftPhotos>;
