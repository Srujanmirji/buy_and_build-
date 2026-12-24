import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { PublicProvider } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { CountTiles } from '@/features/ui/CountTiles';
import { CutOut } from '@/features/ui/CutOut';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { fonts, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { providerPlace } from './providerDisplay';
import { SendError, openBusiness, providerSpoken } from './ProviderRow';
import { tradeCrop, tradeCut, tradeIcon, tradePicture } from './tradePhotos';
import type { SendInterest } from './useSendInterest';
import { useTitleFits } from './useTitleFits';

/** The drawn name column beside the cut-out. */
const NAME_COLUMN = 170 * scale;

interface ProviderFeatureProps {
  provider: PublicProvider;
  place?: string;
  interest: SendInterest;
  /** Search draws the person cut out on the green; a trade's page, which has one above, draws a photo. */
  isCut?: boolean;
}

/** The first business of a list, on the section's green. */
export function ProviderFeature({
  provider,
  place = providerPlace(provider),
  interest,
  isCut = false,
}: ProviderFeatureProps) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const nameStyle = [textStyles.titleSmall, { fontFamily: fonts.heading }];
  const { fits, probe } = useTitleFits(provider.businessName, NAME_COLUMN, nameStyle);
  // A long word in the name, or enlarged text, gets the photo layout.
  const cut = isCut && fits && fontScale <= 1.05 ? tradeCut(provider.category) : null;
  const picture = tradePicture(provider.category);
  const figures = [
    {
      value: provider.experienceYears,
      label: provider.experienceYears === 1 ? 'year in business' : 'years in business',
    },
    {
      value: provider.projectsCompleted,
      label: provider.projectsCompleted === 1 ? 'project' : 'projects',
    },
  ].filter((figure) => figure.value > 0);
  const { isSending, error } = interest.of(provider.listingCode);

  return (
    <View style={[styles.card, { backgroundColor: c.services }]}>
      {isCut ? probe : null}
      <Pressable
        onPress={() => openBusiness(provider)}
        accessibilityRole="button"
        accessibilityLabel={providerSpoken(provider)}
        style={({ pressed }) => [cut ? styles.cutTop : styles.photoTop, pressed && styles.pressed]}
      >
        {cut ? (
          <View style={styles.cut}>
            <CutOut name={cut} height={268 * scale} />
          </View>
        ) : null}
        <View style={cut ? styles.cutWords : styles.words}>
          <Text style={[nameStyle, { color: c.ink }]}>{provider.businessName}</Text>
          <Text style={[textStyles.body, styles.place, { color: c.ink }]}>{place}</Text>
        </View>
        {cut ? null : (
          <View style={[styles.photo, { backgroundColor: c.servicesPale }]}>
            {picture === null ? (
              <Icon name={tradeIcon(provider.category)} size={56} color={c.ink} />
            ) : (
              <Photo source={picture} crop={tradeCrop(picture)} />
            )}
          </View>
        )}
      </Pressable>
      <View style={[styles.panel, { backgroundColor: c.page }]}>
        {figures.length > 0 ? <CountTiles tiles={figures} tone="services" size="large" /> : null}
        <Button
          label="I’m interested"
          accessibilityLabel={`I’m interested in ${provider.businessName}`}
          variant="secondary"
          isLoading={isSending}
          onPress={() => interest.send(provider)}
        />
        <SendError message={error} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 8, borderRadius: radius.sheet, borderCurve: 'continuous', overflow: 'hidden' },
  photoTop: { flexDirection: 'row', justifyContent: 'space-between' },
  words: { flex: 1, paddingTop: 12, paddingLeft: 10 },
  place: { marginTop: 4 },
  photo: {
    width: 176 * scale,
    height: 168 * scale,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.tile,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  // Out to the card's own edges, so the person stands on the white panel.
  // The person stands past the foot of this area, which cuts them off at the waist.
  cutTop: {
    minHeight: 232 * scale,
    marginTop: -8,
    marginHorizontal: -8,
    marginBottom: -8,
    overflow: 'hidden',
  },
  cut: { position: 'absolute', top: 14 * scale, right: 8 * scale },
  cutWords: { width: NAME_COLUMN + 18, paddingTop: 20, paddingLeft: 18, paddingBottom: 16 },
  panel: {
    marginTop: 8,
    padding: 14,
    gap: 12,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
  },
  pressed: { opacity: 0.75 },
});
