import { useEffect, useRef, useState } from 'react';
import { useAnnounce } from '@/lib/useAnnounce';
import { useSessionToken } from '@/lib/useSessionToken';
import { deleteListingPhoto, listListingPhotos, updateListingPhoto, uploadListingPhoto } from '../estate.client';
import { createPhotoQueue, mediaHold, type PhotoApi, type PhotoQueueState } from './photoQueue';
import { tryAgainWords } from './photoTile';

const API: PhotoApi = {
  upload: uploadListingPhoto,
  list: listListingPhotos,
  update: updateListingPhoto,
  remove: deleteListingPhoto,
};

const EMPTY: PhotoQueueState = { items: [], busy: new Set(), takenDown: [] };

/**
 * The wizard's photos and floor plans: the pure queue, drawn. It loads what
 * the server draft holds as soon as there is a draft, so a resumed draft shows
 * its photos, and keeps the session token for drawing them: a draft's photos
 * are shown only to the account that posted it.
 */
export function useDraftPhotos(serverId: string) {
  const [state, setState] = useState<PhotoQueueState>(EMPTY);
  const [problem, setProblem] = useState('');
  // Drawn as a live region, which only Android speaks.
  useAnnounce(problem);
  const [queue] = useState(() => createPhotoQueue(API, { onChange: setState, onProblem: setProblem }));
  // Kept here, not in the video's sheet: the phone goes on converting after the sheet closes.
  const [isVideoPreparing, setVideoPreparing] = useState(false);
  const [videoProblem, setVideoProblem] = useState('');
  // The phone cannot be told to stop converting, so a pick given up on is ignored when it lands.
  const latestPick = useRef(0);
  const startVideoPick = () => {
    const pick = ++latestPick.current;
    setVideoPreparing(true);
    return () => pick === latestPick.current;
  };
  const endVideoPick = () => {
    latestPick.current += 1;
    setVideoPreparing(false);
  };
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
    takenDown: state.takenDown,
    hold: tryAgainWords(mediaHold(queue.hold(), isVideoPreparing)),
    problem,
    setProblem,
    isVideoPreparing,
    startVideoPick,
    endVideoPick,
    videoProblem,
    setVideoProblem,
    token,
  };
}

export type DraftPhotos = ReturnType<typeof useDraftPhotos>;
