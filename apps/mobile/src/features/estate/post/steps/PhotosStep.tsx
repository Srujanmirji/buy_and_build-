import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ListingPhotoTag } from '@buybuild/contracts/types';
import { propertyKind } from '@buybuild/utils/listing-form/amenities';
import { PHOTO_TAG_LABELS, photoTagsFor, takesFloorPlans } from '@buybuild/utils/listing-form/photo-tags';
import { MAX_FLOOR_PLANS, MAX_PHOTOS } from '@buybuild/utils/listing-form/post-photos';
import { suggestedTitle } from '@buybuild/utils/listing-form/post-property';
import { Icon } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import { useColors } from '@/lib/useColors';
import { minTouch, textStyles } from '@/lib/theme';
import { Field, FieldError, type FieldsProps } from '../fields';
import { PHOTO_LOAD_HOLD, type QueuedPhoto } from '../photoQueue';
import type { DraftPhotos } from '../useDraftPhotos';
import type { PickedVideo } from '../publishFlow';
import { MediaSection } from './photos/MediaSection';
import { VideoPicker } from './photos/VideoPicker';

interface PhotosStepProps extends FieldsProps {
  photos: DraftPhotos;
  video: PickedVideo | null;
  onVideo: (video: PickedVideo | null) => void;
}

/**
 * Photos, floor plans, a video, a YouTube link and a title, as on the website.
 * The video is sent only once the listing is posted, as the website does; a
 * voice-over is added on the website.
 */

export function PhotosStep({ draft, errors, update, photos, video, onVideo }: PhotosStepProps) {
  const c = useColors();
  const [tagging, setTagging] = useState<{ photo: QueuedPhoto; name: string } | null>(null);
  const kind = propertyKind(draft.propertyType);
  // Floor plans already picked stay listed if the kind changes, so they can be removed.
  const showsFloorPlans = takesFloorPlans(kind) || photos.floorPlans.length > 0;
  const suggestion = suggestedTitle(draft);
  const offered = photoTagsFor(kind);
  const current = tagging?.photo.tag ?? null;
  // A tag the kind no longer offers stays listed and chosen, as on the website.
  const options: readonly (ListingPhotoTag | null)[] = [
    null,
    ...(current !== null && !offered.includes(current) ? [current] : []),
    ...offered,
  ];

  const choose = (tag: ListingPhotoTag | null) => {
    if (tagging) void photos.queue.setTag(tagging.photo.id, tag);
    setTagging(null);
  };

  return (
    <>
      <MediaSection
        photos={photos}
        kind="photo"
        items={photos.photos}
        max={MAX_PHOTOS}
        title="Photos"
        hint="Listings with photos get far more calls. The first one is the cover."
        onTag={(photo, name) => setTagging({ photo, name })}
      />
      {showsFloorPlans ? (
        <MediaSection
          photos={photos}
          kind="floor_plan"
          items={photos.floorPlans}
          max={MAX_FLOOR_PLANS}
          title="Floor plans"
          hint="A drawing or photo of the layout. Buyers compare these closely."
          onTag={() => undefined}
        />
      ) : null}
      <FieldError message={photos.problem} isLive />
      {photos.hold === PHOTO_LOAD_HOLD ? (
        <Pressable
          onPress={() => {
            photos.setProblem('');
            void photos.queue.reload();
          }}
          accessibilityRole="button"
          accessibilityLabel="Load the photos already on this listing again"
          style={styles.suggest}
        >
          <Text style={[textStyles.subheadline, { color: c.actionText }]}>Load them again</Text>
        </Pressable>
      ) : null}

      <VideoPicker video={video} onVideo={onVideo} />
      <Field
        label="YouTube link"
        isOptional
        value={draft.videoUrl}
        onChangeText={(videoUrl) => update({ videoUrl })}
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={2000}
        hint="A walkthrough on YouTube. Paste the link from Share."
        error={errors.videoUrl}
      />
      <View style={styles.title}>
        <Field
          label="Listing title"
          value={draft.title}
          onChangeText={(title) => update({ title })}
          maxLength={200}
          error={errors.title}
        />
        {suggestion && draft.title.trim() !== suggestion ? (
          <Pressable
            onPress={() => update({ title: suggestion })}
            accessibilityRole="button"
            accessibilityLabel={`Use the title ${suggestion}`}
            style={styles.suggest}
          >
            <Text style={[textStyles.subheadline, { color: c.actionText }]}>Use “{suggestion}”</Text>
          </Pressable>
        ) : null}
      </View>
      <Field
        label="Description"
        isOptional
        value={draft.description}
        onChangeText={(description) => update({ description })}
        multiline
        maxLength={5000}
        placeholder="What makes it a good place to live: light, neighbours, water supply, how far the bus stop is."
        error={errors.description}
      />

      <Sheet isVisible={tagging !== null} title={tagging ? `${tagging.name}: what it shows` : 'What it shows'} onClose={() => setTagging(null)}>
        <View accessibilityRole="radiogroup">
          {options.map((tag) => {
            const isChosen = (tagging?.photo.tag ?? null) === tag;
            return (
              <Pressable
                key={tag ?? 'none'}
                onPress={() => choose(tag)}
                accessibilityRole="radio"
                accessibilityState={{ checked: isChosen }}
                style={({ pressed }) => [styles.row, { borderColor: c.border }, pressed && { backgroundColor: c.surfaceDim }]}
              >
                <Text style={[textStyles.body, styles.grow, { color: c.ink }]}>{tag ? PHOTO_TAG_LABELS[tag] : 'Not sure'}</Text>
                {isChosen ? <Icon name="check" size={20} color={c.actionText} /> : null}
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  title: { gap: 4 },
  suggest: { minHeight: minTouch, justifyContent: 'center', alignSelf: 'flex-start' },
  row: { minHeight: minTouch, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  grow: { flex: 1 },
});
