import { StyleSheet, Text, View } from 'react-native';
import type { PublicProvider } from '@buybuild/contracts/types';
import { ContactPanel } from '@/features/reveals/ContactPanel';
import { Photo } from '@/features/ui/Photo';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { tradeAndPlace } from './providerDisplay';
import { tradeCrop, tradeIcon, tradePicture } from './tradePhotos';

/** A business's number, asked for in a sheet that says who is being asked. */
export function BusinessContact({ provider }: { provider: PublicProvider }) {
  const c = useColors();
  const picture = tradePicture(provider.category);
  const line = tradeAndPlace(provider);

  return (
    <ContactPanel
      subjectType="provider"
      subjectCode={provider.listingCode}
      who="this business"
      isQuiet
      line={line}
      card={
        <View style={[styles.card, { backgroundColor: c.servicesPale }]}>
          <View style={styles.picture}>
            <Photo
              source={picture}
              crop={tradeCrop(picture, 'own')}
              fallbackIcon={tradeIcon(provider.category)}
              iconSize={32}
              emptyColor={c.page}
            />
          </View>
          <View style={styles.words}>
            <Text style={[textStyles.heading, { color: c.ink }]}>{provider.businessName}</Text>
            <Text style={[textStyles.bodySmall, { color: c.ink }]}>{line}</Text>
          </View>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 10,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
  },
  picture: {
    width: 76 * scale,
    height: 76 * scale,
    borderRadius: radius.segment,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  words: { flex: 1 },
});
