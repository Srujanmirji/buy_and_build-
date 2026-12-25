import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { propertyKind } from '@buybuild/utils/listing-form/amenities';
import { photoTagsFor, takesFloorPlans } from '@buybuild/utils/listing-form/photo-tags';
import { MAX_FLOOR_PLANS, MAX_PHOTOS } from '@buybuild/utils/listing-form/post-photos';
import { suggestedTitle } from '@buybuild/utils/listing-form/post-property';
import { TextLink } from '@/features/ui/TextLink';
import { Field, FieldError, Note, type FieldsProps } from '../fields';
import { PHOTO_LOAD_HOLD } from '../photoQueue';
import type { PickedVideo } from '../publishFlow';
import { RowGroup, SheetRow } from '../SheetRow';
import type { DraftPhotos } from '../useDraftPhotos';
import { PhotoGrid } from './photos/PhotoGrid';
import { VideoPicker } from './photos/VideoPicker';

interface PhotosStepProps extends FieldsProps {
  photos: DraftPhotos;
  video: PickedVideo | null;
  onVideo: (video: PickedVideo | null) => void;
}

/** How far the cover reaches up into the header: the header leaves that much room. */
export const PHOTOS_LIFT = 120;

/** The design's box for the description; it grows with the text. */
const DESCRIPTION_HEIGHT = 152;

/**
 * Photos, a title, and what else there is to show: floor plans, a video, a
 * YouTube link, as on the website. The video is sent only once the listing is
 * posted, as the website does; a voice-over is added on the website.
 */
export function PhotosStep({ draft, errors, update, photos, video, onVideo }: PhotosStepProps) {
  const kind = propertyKind(draft.propertyType);
  const plans = photos.floorPlans.length;
  // Floor plans already picked stay listed if the kind changes, so they can be removed.
  const showsFloorPlans = takesFloorPlans(kind) || plans > 0;
  const hasFailedPlan = photos.floorPlans.some((plan) => plan.status === 'failed');
  const suggestion = suggestedTitle(draft);
  // Once the link is refused its field stays on the page: it must not move back into a row while being mended.
  const [isLinkShown, setLinkShown] = useState(false);
  if (errors.videoUrl && !isLinkShown) setLinkShown(true);
  const link = (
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
  );

  return (
    <>
      <View style={styles.photos}>
        <PhotoGrid photos={photos} kind="photo" items={photos.photos} max={MAX_PHOTOS} tags={photoTagsFor(kind)} />
        <FieldError message={photos.problem} isLive />
        {photos.hold === PHOTO_LOAD_HOLD ? (
          <TextLink
            label="Load them again"
            accessibilityLabel="Load the photos already on this listing again"
            onPress={() => {
              photos.setProblem('');
              void photos.queue.reload();
            }}
          />
        ) : null}
      </View>

      <View style={styles.words}>
        {isLinkShown ? link : null}
        <View>
          <Field label="Listing title" value={draft.title} onChangeText={(title) => update({ title })} maxLength={200} error={errors.title} />
          {suggestion && draft.title.trim() !== suggestion ? (
            <TextLink label={`Use “${suggestion}”`} accessibilityLabel={`Use the title ${suggestion}`} onPress={() => update({ title: suggestion })} />
          ) : null}
        </View>
        <Field
          label="Description"
          isOptional
          value={draft.description}
          onChangeText={(description) => update({ description })}
          multiline
          multilineHeight={DESCRIPTION_HEIGHT}
          maxLength={5000}
          placeholder="What makes it a good place to live: light, neighbours, water supply, how far the bus stop is."
          error={errors.description}
        />
      </View>

      {/* The failed-photo board draws the rows with no heading. */}
      <RowGroup title={photos.photos.some((photo) => photo.status === 'failed') ? undefined : 'More to show'}>
        {showsFloorPlans ? (
          <SheetRow title="Floor plans" value={plans > 0 ? `${plans} added` : ''} error={hasFailedPlan ? 'A floor plan did not upload.' : undefined}>
            <Note>A drawing or photo of the layout. Buyers compare these closely.</Note>
            <PhotoGrid photos={photos} kind="floor_plan" items={photos.floorPlans} max={MAX_FLOOR_PLANS} />
            <FieldError message={photos.problem} isLive />
          </SheetRow>
        ) : null}
        <SheetRow title="Video" value={photos.isVideoPreparing ? 'Preparing…' : video ? 'Added' : ''} error={photos.videoProblem}>
          <VideoPicker photos={photos} video={video} onVideo={onVideo} />
        </SheetRow>
        {isLinkShown ? null : (
          <SheetRow title="YouTube link" value={draft.videoUrl.trim() ? 'Added' : ''}>
            {link}
          </SheetRow>
        )}
      </RowGroup>
    </>
  );
}

const styles = StyleSheet.create({
  photos: { marginTop: -PHOTOS_LIFT, gap: 12 },
  words: { marginTop: 32, marginBottom: 28, gap: 20 },
});
