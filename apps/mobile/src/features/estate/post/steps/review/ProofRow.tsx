import { useRef, useState } from 'react';
import { AccessibilityInfo, Modal, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ListingDocument } from '@buybuild/contracts/types';
import { listMyListingDocuments, uploadListingDocument } from '@/features/estate/estate.client';
import { IconRow } from '@/features/estate/IconRow';
import { launchPicker } from '@/features/ui/PhotoSourceSheet';
import { useReduceMotion } from '@/lib/motion';
import { onlyPhoto } from '@/lib/photoCopies';
import { photoFailedWords, type PhotoFrom } from '@/lib/photoFrom';
import { useUpload } from '@/lib/useUpload';
import { documentName, sendDocument, type PickedDocument } from '../../documents';
import { FieldError } from '../../fields';
import { exportedImage } from '../../pickedImage';
import { DocumentsPage } from './DocumentsPage';

type Kind = ListingDocument['kind'];

/** The documents on file for a draft, and adding or replacing one. */
function useDocuments(listingId: string) {
  const queryClient = useQueryClient();
  const key = ['listing-documents', listingId];
  const documents = useQuery({ queryKey: key, queryFn: () => listMyListingDocuments(listingId) });
  const [busy, setBusy] = useState<Kind | null>(null);
  const upload = useUpload();
  /** The busy one is still being handed over by the phone, not going up yet. */
  const [isPreparing, setPreparing] = useState(false);
  const [problems, setProblems] = useState<Partial<Record<Kind, string>>>({});
  // The last file for each kind that did not go up, so Try again does not ask for it twice. `isEarlier`: a photo chosen since could not be read.
  const [failed, setFailed] = useState<Partial<Record<Kind, { file: PickedDocument; isEarlier: boolean }>>>({});

  const send = async (kind: Kind, label: string, file: PickedDocument) => {
    setBusy(kind);
    setProblems((now) => ({ ...now, [kind]: undefined }));
    const options = upload.start();
    const result = await sendDocument(documents.data ?? [], file, (picked) =>
      uploadListingDocument(listingId, kind, { ...picked, name: documentName(picked, label) }, options),
    );
    setBusy(null);
    if (result.ok) {
      queryClient.setQueryData(key, result.documents);
      setFailed((now) => ({ ...now, [kind]: undefined }));
      AccessibilityInfo.announceForAccessibility(`${label} uploaded.`);
      return;
    }
    setProblems((now) => ({ ...now, [kind]: result.message }));
    setFailed((now) => ({ ...now, [kind]: { file, isEarlier: false } }));
    // A cancelled or dropped paper may be stored already: show what is really on file.
    void documents.refetch();
    AccessibilityInfo.announceForAccessibility(result.message);
  };

  const pick = async (kind: Kind, label: string, from: PhotoFrom) => {
    let file: PickedDocument | null = null;
    setBusy(kind);
    setPreparing(true);
    try {
      const result = await launchPicker(from, {
        mediaTypes: ['images'],
        // iPhone photos are HEIC, which the API does not take: ask iOS for a JPEG instead.
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
        quality: 0.9,
        exif: false,
      });
      const asset = onlyPhoto(result);
      if (asset) file = { ...exportedImage(asset), name: asset.fileName ?? '' };
    } catch (cause) {
      const words = photoFailedWords(from, cause);
      setProblems((now) => ({ ...now, [kind]: words }));
      setFailed((now) => {
        const last = now[kind];
        return last ? { ...now, [kind]: { ...last, isEarlier: true } } : now;
      });
      AccessibilityInfo.announceForAccessibility(words);
    } finally {
      setPreparing(false);
      setBusy(null);
    }
    // Not awaited: the choosing sheet closes now, and the card shows the upload.
    if (file) void send(kind, label, file);
  };

  return { documents, busy, isPreparing, problems, failed, pick, send, percent: upload.percent, cancel: upload.cancel };
}

export type Documents = ReturnType<typeof useDocuments>;

/**
 * Proof of ownership on the review step of a saved draft, for any poster (the
 * website offers it from My listings): a row that opens its own page. Private:
 * only the poster and a reviewer ever open a file, so the app lists what is on
 * file and never previews or links it. The API has no way to take a document
 * off, so a new one replaces the old.
 */
export function ProofRow({ listingId, steps, onLeave }: { listingId: string; steps: number; onLeave: () => void }) {
  const [isOpen, setOpen] = useState(false);
  const isReduced = useReduceMotion();
  const proof = useDocuments(listingId);
  const { documents, busy, isPreparing, problems } = proof;
  // "Not added" only once it is known that nothing is there.
  const files = documents.data?.length ?? 0;
  const state = busy ? (isPreparing ? 'Preparing…' : 'Uploading…') : !documents.isSuccess ? '' : files > 0 ? `${files} ${files === 1 ? 'file' : 'files'} added` : 'Not added';
  const close = () => setOpen(false);
  // iPhone drops an alert raised while a page is closing, so leaving the form waits until this one has gone.
  const isLeaving = useRef(false);
  const leaveForm = () => {
    close();
    if (process.env.EXPO_OS === 'ios') isLeaving.current = true;
    else onLeave();
  };
  const onDismiss = () => {
    if (!isLeaving.current) return;
    isLeaving.current = false;
    onLeave();
  };

  return (
    <View>
      <IconRow icon="shield" title="Proof of ownership" note={[state, 'Only you and our review team can open it'].filter(Boolean).join('. ')} onPress={() => setOpen(true)} />
      <FieldError message={Object.values(problems).find(Boolean)} />
      <Modal visible={isOpen} animationType={isReduced ? 'fade' : 'slide'} statusBarTranslucent navigationBarTranslucent onRequestClose={close} onDismiss={onDismiss}>
        <DocumentsPage proof={proof} steps={steps} onClose={close} onLeave={leaveForm} />
      </Modal>
    </View>
  );
}
