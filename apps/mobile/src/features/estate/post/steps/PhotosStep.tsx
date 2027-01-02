import { StyleSheet, View } from 'react-native';
import { propertyKind } from '@buybuild/utils/listing-form/amenities';
import { photoTagsFor, takesFloorPlans } from '@buybuild/utils/listing-form/photo-tags';
import { MAX_FLOOR_PLANS, MAX_PHOTOS } from '@buybuild/utils/listing-form/post-photos';
import { suggestedTitle } from '@buybuild/utils/listing-form/post-property';
import { TextLink } from '@/features/ui/TextLink';
import { Field, FieldError, type FieldsProps } from '../fields';
import { Block, TipCard } from '../parts';
import { PHOTO_LOAD_HOLD, takenDownLines } from '../photoQueue';
import type { PickedVideo } from '../publishFlow';
import type { DraftPhotos } from '../useDraftPhotos';
import { PhotoGrid } from './photos/PhotoGrid';
import { VideoPicker } from './photos/VideoPicker';

interface PhotosStepProps extends FieldsProps {
  photos: DraftPhotos;
  video: PickedVideo | null;
  onVideo: (video: PickedVideo | null) => void;
}

/** The design's box for the description; it grows with the text. */
const DESCRIPTION_HEIGHT = 126;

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
  const suggestion = suggestedTitle(draft);
  return (
    <>
      {photos.takenDown.length > 0 ? (
        <TipCard icon="warning" tone="danger" title="Removed by Buy N Build">
          {takenDownLines(photos.takenDown)}
        </TipCard>
      ) : null}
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

      <Block>
        <View>
          <Field label="Listing title" value={draft.title} onChangeText={(title) => update({ title })} maxLength={200} error={errors.title} />
          {suggestion && draft.title.trim() !== suggestion ? (
            <TextLink label={`Use ${suggestion}`} accessibilityLabel={`Use the title ${suggestion}`} onPress={() => update({ title: suggestion })} />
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
          hint="Leave out phone numbers. Buyers can call you from the app."
          error={errors.description}
        />
      </Block>

      {showsFloorPlans ? (
        <Block>
          <PhotoGrid photos={photos} kind="floor_plan" items={photos.floorPlans} max={MAX_FLOOR_PLANS} />
        </Block>
      ) : null}

      <Block title="Video" isOptional>
        <VideoPicker photos={photos} video={video} onVideo={onVideo} />
        <Field
          label="YouTube link"
          value={draft.videoUrl}
          onChangeText={(videoUrl) => update({ videoUrl })}
          keyboardType="url"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={2000}
          placeholder="Paste the link here"
          error={errors.videoUrl}
        />
      </Block>

      <TipCard icon="image" title="Photos that help">
        Daylight, clean rooms and one photo of the road in front.
      </TipCard>
    </>
  );
}

const styles = StyleSheet.create({
  photos: { gap: 12 },
});
