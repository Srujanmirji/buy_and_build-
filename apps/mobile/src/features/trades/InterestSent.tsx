import { useEffect } from 'react';
import { router } from 'expo-router';
import { AccessibilityInfo, BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { MyInterest } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { FactRows } from '@/features/ui/FactRows';
import { PhotoHero } from '@/features/ui/PhotoHero';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { StickyAction } from '@/features/ui/StickyAction';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { tradePhoto } from './tradePhotos';

interface InterestSentProps extends Pick<MyInterest, 'businessName' | 'category' | 'service'> {
  /** The district that was sent, or null when none was. */
  area: string | null;
  onClose: () => void;
}

/**
 * After "I'm interested", once the server has taken it: exactly what the
 * business was told. Part of the business's page, so no link can open it
 * without anything having been sent.
 */
export function InterestSent({ businessName, category, service, area, onClose }: InterestSentProps) {
  const c = useColors();

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility('Interest sent');
    // Android's Back closes this, as the cross does, rather than leaving the business too.
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => back.remove();
  }, [onClose]);

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.page}>
        <PhotoHero
          photo={tradePhoto(category, 'sent')}
          noPhotoLabel="No photo yet"
          ratio={560 / 412}
          textRise={148}
          title="Interest sent"
          actionsGap={8}
          top={<RoundIconButton icon="close" label="Close" onPress={onClose} variant="onPhoto" />}
        >
          <Text style={[textStyles.heading, { color: c.ink }]}>{`${businessName} does not see\nyour name or number`}</Text>
        </PhotoHero>
        <View style={styles.seen}>
          <Text style={[textStyles.groupLabel, { color: c.muted }]} accessibilityRole="header">
            All they see
          </Text>
          <FactRows
            facts={[
              ...(area === null ? [] : [{ label: 'Someone in', value: area }]),
              { label: 'Needs', value: service },
              { label: 'Sent', value: 'Today' },
            ]}
          />
        </View>
      </ScrollView>
      <StickyAction>
        <Button label="See my interests" variant="secondary" onPress={() => router.dismissTo('/interests')} />
      </StickyAction>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 24 },
  seen: { paddingHorizontal: pageEdge, paddingTop: 36, gap: 12 },
});
