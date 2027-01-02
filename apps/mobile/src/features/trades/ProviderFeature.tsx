import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { PublicProvider } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { CutOut } from '@/features/ui/CutOut';
import { Photo } from '@/features/ui/Photo';
import { radius, scale, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { providerFacts, tradeLabel } from './providerDisplay';
import { InterestButton, SendError, openBusiness, providerSpoken } from './ProviderRow';
import { tradeCrop, tradeCut, tradeIcon, tradePicture } from './tradePhotos';
import type { SendInterest } from './useSendInterest';

/** The other services named on the card; its page has them all. */
const ALSO_SHOWN = 3;

interface ProviderFeatureProps {
  provider: PublicProvider;
  place: string;
  interest: SendInterest;
}

/** The first business of a trade: a big picture of the trade, who they are, and both ways on. */
export function ProviderFeature({ provider, place, interest }: ProviderFeatureProps) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const cut = tradeCut(provider.category);
  const picture = tradePicture(provider.category);
  const facts = providerFacts(provider);
  const also = (provider.alsoCategories ?? [])
    .filter((trade) => trade !== provider.category)
    .slice(0, ALSO_SHOWN);
  const { isOwn, error } = interest.of(provider.listingCode);

  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      <Pressable
        onPress={() => openBusiness(provider)}
        accessibilityRole="button"
        accessibilityLabel={providerSpoken(provider)}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <View
          style={[
            styles.picture,
            !cut && picture === null && styles.iconOnly,
            { backgroundColor: c.tint },
          ]}
        >
          {cut ? (
            <CutOut name={cut} height={212 * scale} />
          ) : (
            <Photo
              source={picture}
              crop={tradeCrop(picture)}
              fallbackIcon={tradeIcon(provider.category)}
              iconSize={64}
              emptyColor={c.tint}
            />
          )}
        </View>
        <View style={styles.words}>
          <Text style={[textStyles.heading, { color: c.ink }]}>{provider.businessName}</Text>
          <Text style={[textStyles.body, { color: c.muted }]}>{place}</Text>
          {facts.length > 0 ? (
            <Text style={[textStyles.noteStrong, { color: c.ink }]}>{facts.join(', ')}</Text>
          ) : null}
          {also.length > 0 ? (
            <View style={styles.tags}>
              {also.map((trade) => (
                <View key={trade} style={[styles.tag, { backgroundColor: c.surface }]}>
                  <Text style={[textStyles.captionStrong, { color: c.ink }]}>
                    {tradeLabel(trade)}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </Pressable>
      <View style={[styles.buttons, fontScale >= stackFromScale && styles.stacked]}>
        {isOwn ? null : (
          <View style={styles.see}>
            <Button
              label="See details"
              accessibilityLabel={`See details, ${provider.businessName}`}
              variant="soft"
              onPress={() => openBusiness(provider)}
            />
          </View>
        )}
        <View style={styles.ask}>
          <InterestButton provider={provider} interest={interest} />
        </View>
      </View>
      <SendError message={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 8, borderRadius: radius.card, borderCurve: 'continuous' },
  picture: {
    height: 220 * scale,
    justifyContent: 'flex-end',
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  // A trade with no picture has only its icon, which needs no tall block of colour.
  iconOnly: { height: 120 },
  words: { gap: 4, paddingHorizontal: 6, paddingTop: 10 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  tag: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  // Wraps where large words would push the second past the card.
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 6,
    paddingBottom: 6,
  },
  stacked: { flexDirection: 'column', flexWrap: 'nowrap' },
  see: { flexGrow: 1 },
  ask: { flexGrow: 1.4 },
  pressed: { opacity: 0.75 },
});
