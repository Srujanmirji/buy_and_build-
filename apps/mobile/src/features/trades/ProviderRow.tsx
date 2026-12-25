import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicProvider } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { Photo, type PhotoSource } from '@/features/ui/Photo';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { providerFacts, providerPlace, tradeLabel } from './providerDisplay';
import { tradeCrop, tradeIcon, tradeRowPhoto } from './tradePhotos';
import type { SendInterest } from './useSendInterest';

/** What a card says to a screen reader: the trade is often only in the photo or the heading. */
export function providerSpoken(provider: PublicProvider): string {
  return [
    provider.businessName,
    tradeLabel(provider.category),
    providerPlace(provider),
    ...providerFacts(provider),
  ].join(', ');
}

export const openBusiness = (provider: PublicProvider) =>
  router.push(`/services/${provider.listingCode}`);

interface CardProps {
  provider: PublicProvider;
  /** Its place in the list, so neighbours of one trade get different pictures. */
  index: number;
  interest: SendInterest;
}

/** Near you, on Services' Home: the figures in two tiles and both buttons. */
export function NearCard({ provider, index, detail, interest }: CardProps & { detail: string }) {
  const c = useColors();
  const figures = [
    { value: provider.experienceYears, label: provider.experienceYears === 1 ? 'year' : 'years' },
    {
      value: provider.projectsCompleted,
      label: provider.projectsCompleted === 1 ? 'project' : 'projects',
    },
  ].filter((figure) => figure.value > 0);
  const { isOwn, error } = interest.of(provider.listingCode);

  return (
    <View style={[styles.card, { backgroundColor: c.page, borderColor: c.line }]}>
      <Pressable
        onPress={() => openBusiness(provider)}
        accessibilityRole="button"
        accessibilityLabel={providerSpoken(provider)}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <TradeSquare provider={provider} index={index} width={116} height={128} />
        <View style={styles.words}>
          <Text style={[textStyles.rowTitle, styles.name, { color: c.ink }]}>
            {provider.businessName}
          </Text>
          <Text style={[textStyles.note, { color: c.muted }]}>{detail}</Text>
          {figures.length > 0 ? (
            <View style={styles.figures}>
              {figures.map(({ value, label }) => (
                <View key={label} style={[styles.figure, { backgroundColor: c.servicesPale }]}>
                  <Text style={[textStyles.heading, { color: c.ink }]}>{value}</Text>
                  <Text style={[textStyles.caption, { color: c.ink }]}>{label}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </Pressable>
      {isOwn ? (
        <View style={styles.under}>
          <InterestButton provider={provider} interest={interest} />
        </View>
      ) : (
        <View style={styles.buttons}>
          <View style={styles.see}>
            {/* The design says "See work"; a search result does not say whether there is any. */}
            <Button
              label="See details"
              accessibilityLabel={`See details, ${provider.businessName}`}
              variant="secondary"
              onPress={() => openBusiness(provider)}
            />
          </View>
          <View style={styles.ask}>
            <InterestButton provider={provider} interest={interest} />
          </View>
        </View>
      )}
      <SendError message={error} />
    </View>
  );
}

/** A business in a trade's list or in Search. */
export function ProviderRow({ provider, index, detail, interest }: CardProps & { detail: string }) {
  const c = useColors();
  const facts = providerFacts(provider);
  const { error } = interest.of(provider.listingCode);

  return (
    <View style={[styles.card, { backgroundColor: c.page, borderColor: c.line }]}>
      <Pressable
        onPress={() => openBusiness(provider)}
        accessibilityRole="button"
        accessibilityLabel={providerSpoken(provider)}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <TradeSquare provider={provider} index={index} width={124} height={124} />
        <View style={styles.words}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{provider.businessName}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>{detail}</Text>
          {facts.length > 0 ? (
            <View style={[styles.facts, { backgroundColor: c.servicesPale }]}>
              {facts.map((fact) => {
                const [number, ...rest] = fact.split(' ');
                return (
                  <Text key={fact} style={[textStyles.note, { color: c.ink }]}>
                    <Text style={textStyles.noteStrong}>{number}</Text> {rest.join(' ')}
                  </Text>
                );
              })}
            </View>
          ) : null}
        </View>
      </Pressable>
      <View style={styles.under}>
        <InterestButton provider={provider} interest={interest} variant="secondary" />
      </View>
      <SendError message={error} />
    </View>
  );
}

/** "I'm interested" on a card; on your own business, the way to its page instead. */
export function InterestButton({
  provider,
  interest,
  variant,
}: {
  provider: PublicProvider;
  interest: SendInterest;
  variant?: 'secondary';
}) {
  const { isOwn, isSending } = interest.of(provider.listingCode);
  return isOwn ? (
    <Button
      label="See your page"
      accessibilityLabel={`See your page, ${provider.businessName}`}
      variant="secondary"
      onPress={() => openBusiness(provider)}
    />
  ) : (
    <Button
      label="I’m interested"
      accessibilityLabel={`I’m interested in ${provider.businessName}`}
      variant={variant}
      isLoading={isSending}
      onPress={() => interest.send(provider)}
    />
  );
}

/** A picture of the trade, or its icon on the section's green. */
function TradeSquare({
  provider,
  index,
  width,
  height,
}: {
  provider: PublicProvider;
  index: number;
  width: number;
  height: number;
}) {
  const c = useColors();
  const photo: PhotoSource = tradeRowPhoto(provider.category, index);
  return (
    <View
      style={[
        styles.square,
        { width: width * scale, minHeight: height * scale, backgroundColor: c.services },
      ]}
    >
      {photo === null ? (
        <Icon name={tradeIcon(provider.category)} size={44} color={c.ink} />
      ) : (
        <Photo source={photo} crop={tradeCrop(photo)} />
      )}
    </View>
  );
}

export function SendError({ message }: { message: string | null }) {
  const c = useColors();
  return message ? (
    <Text style={[textStyles.note, styles.error, { color: c.danger }]} accessibilityRole="alert">
      {message}
    </Text>
  ) : null;
}

const styles = StyleSheet.create({
  card: { padding: 12, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  row: { flexDirection: 'row', gap: 14 },
  square: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  words: { flex: 1 },
  name: { marginTop: 2 },
  figures: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  figure: {
    flexGrow: 1,
    flexBasis: 72,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.segment,
    borderCurve: 'continuous',
  },
  facts: {
    marginTop: 'auto',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: radius.segment,
    borderCurve: 'continuous',
  },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 12 },
  see: { flex: 1 },
  ask: { flex: 1.25 },
  under: { marginTop: 12 },
  error: { marginTop: 8 },
  pressed: { opacity: 0.75 },
});
