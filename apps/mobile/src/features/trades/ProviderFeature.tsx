import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicProvider } from '@buybuild/contracts/types';
import { Photo } from '@/features/ui/Photo';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { providerFacts, providerPlace } from './providerDisplay';
import { providerSpoken } from './ProviderRow';
import { tradePhoto } from './tradePhotos';

/** The first business of a search, over a large photo of its trade. */
export function ProviderFeature({ provider }: { provider: PublicProvider }) {
  const c = useColors();
  const facts = providerFacts(provider);
  return (
    <Pressable
      onPress={() => router.push(`/services/${provider.listingCode}`)}
      accessibilityRole="button"
      accessibilityLabel={providerSpoken(provider)}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <View style={styles.photo}>
        <Photo source={tradePhoto(provider.category, 'wide')} iconSize={40} />
      </View>
      <Text style={[textStyles.title, styles.name, { color: c.ink }]}>{provider.businessName}</Text>
      <Text style={[textStyles.body, styles.place, { color: c.inkSoft }]}>{providerPlace(provider)}</Text>
      {facts.length > 0 ? <Text style={[textStyles.body, styles.facts, { color: c.muted }]}>{facts.join(' · ')}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  photo: { aspectRatio: 372 / 340, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  name: { marginTop: 16 },
  place: { marginTop: 4 },
  facts: { marginTop: 2 },
  pressed: { opacity: 0.75 },
});
