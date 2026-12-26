import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { PublicProvider } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { Photo } from '@/features/ui/Photo';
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

interface ProviderRowProps {
  provider: PublicProvider;
  /** Its place in the list, so neighbours of one trade get different pictures. */
  index: number;
  /** Under the name: "Contractor, Navanagar", or only the place where the trade is in the heading. */
  detail: string;
  interest: SendInterest;
}

/** A business in any list: a small picture of its trade, who they are, and "I'm interested". */
export function ProviderRow({ provider, index, detail, interest }: ProviderRowProps) {
  const { error } = interest.of(provider.listingCode);
  const isBeside = useIsBeside();
  return (
    <ProviderSummary
      provider={provider}
      index={index}
      detail={detail}
      onPress={() => openBusiness(provider)}
      action={
        <InterestButton provider={provider} interest={interest} isSmall isStretched={!isBeside} />
      }
    >
      <SendError message={error} />
    </ProviderSummary>
  );
}

/** Whether a row has room for its button at the right. */
export function useIsBeside(): boolean {
  const { width, fontScale } = useWindowDimensions();
  return width >= 380 && fontScale <= 1.15;
}

type Shown = Pick<
  PublicProvider,
  'businessName' | 'category' | 'experienceYears' | 'projectsCompleted'
>;

/** The card itself, which also shows an owner how people see their business. */
export function ProviderSummary({
  provider,
  index,
  detail,
  onPress,
  accessibilityLabel,
  action,
  children,
}: {
  provider: Shown;
  index: number;
  detail: string;
  onPress?: () => void;
  accessibilityLabel?: string;
  /** The row's button: beside the words, or under them where they would have no room. */
  action?: ReactNode;
  /** Under the row. */
  children?: ReactNode;
}) {
  const c = useColors();
  const photo = tradeRowPhoto(provider.category, index);
  const facts = providerFacts(provider);
  const isBeside = useIsBeside();
  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      <View style={isBeside ? styles.beside : styles.stacked}>
        <Pressable
          onPress={onPress}
          disabled={!onPress}
          accessibilityRole={onPress ? 'button' : undefined}
          accessibilityLabel={
            accessibilityLabel ??
            [provider.businessName, tradeLabel(provider.category), detail, ...facts].join(', ')
          }
          style={({ pressed }) => [styles.row, isBeside && styles.grow, pressed && styles.pressed]}
        >
          <View style={styles.photo}>
            <Photo
              source={photo}
              crop={tradeCrop(photo)}
              fallbackIcon={tradeIcon(provider.category)}
              iconSize={36}
              emptyColor={c.tint}
            />
          </View>
          <View style={styles.words}>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>{provider.businessName}</Text>
            <Text style={[textStyles.note, { color: c.muted }]}>{detail}</Text>
            {facts.length > 0 ? (
              <Text style={[textStyles.noteStrong, styles.facts, { color: c.ink }]}>
                {facts.join(', ')}
              </Text>
            ) : null}
          </View>
        </Pressable>
        {isBeside && action ? <View style={styles.action}>{action}</View> : action}
      </View>
      {children}
    </View>
  );
}

/** "I'm interested" on a card; on your own business, the way to its page instead. */
export function InterestButton({
  provider,
  interest,
  isSmall = false,
  isStretched = true,
}: {
  provider: PublicProvider;
  interest: SendInterest;
  /** The soft button of a row, not the main one of a big card. */
  isSmall?: boolean;
  isStretched?: boolean;
}) {
  const { isOwn, isSending } = interest.of(provider.listingCode);
  const size = isSmall ? 'small' : 'regular';
  return isOwn ? (
    <Button
      label="See your page"
      accessibilityLabel={`See your page, ${provider.businessName}`}
      variant="secondary"
      size={size}
      isStretched={isStretched}
      onPress={() => openBusiness(provider)}
    />
  ) : (
    <Button
      label="I’m interested"
      accessibilityLabel={`I’m interested in ${provider.businessName}`}
      variant={isSmall ? 'soft' : 'primary'}
      size={size}
      isStretched={isStretched}
      isLoading={isSending}
      onPress={() => interest.send(provider)}
    />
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
  card: { padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  photo: {
    width: 84 * scale,
    minHeight: 84 * scale,
    alignSelf: 'stretch',
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  words: { flex: 1, gap: 2, paddingVertical: 4 },
  facts: { marginTop: 4 },
  beside: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // Its own box: a small button hugs the top of a row.
  action: { justifyContent: 'center' },
  stacked: { gap: 12 },
  grow: { flex: 1 },
  error: { marginTop: 8 },
  pressed: { opacity: 0.75 },
});
