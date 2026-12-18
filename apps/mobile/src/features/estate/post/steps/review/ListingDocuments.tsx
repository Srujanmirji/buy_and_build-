import { useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ListingDocument } from '@buybuild/contracts/types';
import { listMyListingDocuments, uploadListingDocument } from '@/features/estate/estate.client';
import { Button } from '@/features/ui/Button';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { DOCUMENT_KINDS, documentName, sendDocument, type PickedDocument } from '../../documents';
import { Subhead } from '../../fields';

type Kind = ListingDocument['kind'];

/**
 * Proof of ownership on the review step of a saved draft, for any poster (the
 * website offers it from My listings). Private: only the poster and a reviewer ever open a file, so the
 * app lists what is on file and never previews or links it. The API has no way
 * to take a document off, so a new one replaces the old.
 */
export function ListingDocuments({ listingId }: { listingId: string }) {
  const c = useColors();
  const queryClient = useQueryClient();
  const key = ['listing-documents', listingId];
  const documents = useQuery({ queryKey: key, queryFn: () => listMyListingDocuments(listingId) });
  const [busy, setBusy] = useState<Kind | null>(null);
  const [problems, setProblems] = useState<Partial<Record<Kind, string>>>({});
  // The last file for each kind that did not go up, so Try again does not ask for it twice.
  const [failed, setFailed] = useState<Partial<Record<Kind, PickedDocument>>>({});

  const send = async (kind: Kind, label: string, file: PickedDocument) => {
    setBusy(kind);
    setProblems((now) => ({ ...now, [kind]: undefined }));
    const result = await sendDocument(documents.data ?? [], file, (picked) =>
      uploadListingDocument(listingId, kind, { ...picked, name: documentName(picked, label) }),
    );
    setBusy(null);
    if (result.ok) {
      queryClient.setQueryData(key, result.documents);
      setFailed((now) => ({ ...now, [kind]: undefined }));
      AccessibilityInfo.announceForAccessibility(`${label} uploaded.`);
      return;
    }
    setProblems((now) => ({ ...now, [kind]: result.message }));
    setFailed((now) => ({ ...now, [kind]: file }));
    AccessibilityInfo.announceForAccessibility(result.message);
  };

  const pick = async (kind: Kind, label: string) => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      // iPhone photos are HEIC, which the API does not take: ask iOS for a JPEG instead.
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      quality: 0.9,
      exif: false,
    });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    await send(kind, label, {
      uri: asset.uri,
      mimeType: asset.mimeType ?? 'image/jpeg',
      size: asset.fileSize ?? null,
      name: asset.fileName ?? '',
    });
  };

  return (
    <View style={styles.section}>
      <Subhead>Verification documents</Subhead>
      <Text style={[textStyles.footnote, { color: c.muted }]}>
        Only you and our review team can open these. A listing with proof on file can earn the Verified badge.
      </Text>
      {documents.isPending ? <ActivityIndicator accessibilityLabel="Loading your documents" color={c.action} /> : null}
      {documents.isError ? (
        <View style={styles.row}>
          <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert">
            {documents.error instanceof Error ? documents.error.message : 'Could not load your documents.'}
          </Text>
          <Button label="Try again" variant="secondary" onPress={() => void documents.refetch()} />
        </View>
      ) : null}
      {documents.isSuccess
        ? DOCUMENT_KINDS.map(({ kind, label, hint }) => {
            const existing = documents.data.find((row) => row.kind === kind);
            const retry = failed[kind];
            return (
              <View key={kind} style={[styles.card, { borderColor: c.border, backgroundColor: c.surface }]}>
                <Text style={[textStyles.headline, { color: c.ink }]}>{label}</Text>
                <Text style={[textStyles.footnote, { color: c.muted }]}>{hint}</Text>
                {existing ? (
                  <Text style={[textStyles.footnote, { color: c.success }]}>
                    On file: {existing.fileName}, uploaded {new Date(existing.uploadedAt).toLocaleDateString('en-IN')}
                  </Text>
                ) : null}
                {busy === kind ? (
                  <Text style={[textStyles.footnote, { color: c.muted }]} accessibilityLiveRegion="polite">
                    Uploading…
                  </Text>
                ) : null}
                {problems[kind] ? (
                  <Text style={[textStyles.footnote, { color: c.error }]} accessibilityRole="alert">
                    {problems[kind]}
                  </Text>
                ) : null}
                <Button
                  label={existing ? `Replace ${label.toLowerCase()}` : `Add ${label.toLowerCase()}`}
                  variant="secondary"
                  onPress={() => void pick(kind, label)}
                  isLoading={busy === kind}
                  disabled={busy !== null}
                  accessibilityHint="Choose a photo or scan from your gallery"
                />
                {retry ? <Button label="Try that file again" variant="secondary" onPress={() => void send(kind, label, retry)} disabled={busy !== null} /> : null}
              </View>
            );
          })
        : null}
      <Text style={[textStyles.footnote, { color: c.muted }]}>
        Photos and scans only here (JPEG, PNG or WebP, up to 8MB). To send a PDF, add it from the website.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  row: { gap: 8 },
  card: { gap: 8, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.card },
});
