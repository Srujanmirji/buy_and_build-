import { useEffect, useState } from 'react';
import { useSessionToken } from '@/lib/useSessionToken';
import { deleteListingPhoto, listListingPhotos, updateListingPhoto, uploadListingPhoto } from '../estate.client';
import { createPhotoQueue, type PhotoApi, type PhotoQueueState } from './photoQueue';

const API: PhotoApi = {
  upload: uploadListingPhoto,
  list: listListingPhotos,
  update: updateListingPhoto,
  remove: deleteListingPhoto,
};

const EMPTY: PhotoQueueState = { items: [], busy: new Set() };

/**
 * The wizard's photos and floor plans: the pure queue, drawn. It loads what
 * the server draft holds as soon as there is a draft, so a resumed draft shows
 * its photos, and keeps the session token for drawing them: a draft's photos
 * are shown only to the account that posted it.
 */
export function useDraftPhotos(serverId: string) {
  const [state, setState] = useState<PhotoQueueState>(EMPTY);
  const [problem, setProblem] = useState('');
  const [queue] = useState(() => createPhotoQueue(API, { onChange: setState, onProblem: setProblem }));
  const token = useSessionToken();

  // A replaced draft is handed over by restart(), so only the first draft is loaded here.
  useEffect(() => {
    if (serverId && queue.listing() === '') void queue.load(serverId);
  }, [queue, serverId]);

  return {
    queue,
    photos: state.items.filter((item) => item.kind === 'photo'),
    floorPlans: state.items.filter((item) => item.kind === 'floor_plan'),
    busy: state.busy,
    hold: queue.hold(),
    problem,
    setProblem,
    token,
  };
}

export type DraftPhotos = ReturnType<typeof useDraftPhotos>;
