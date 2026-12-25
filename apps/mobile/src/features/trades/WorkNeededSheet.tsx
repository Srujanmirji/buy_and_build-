import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { Sheet } from '@/features/ui/Sheet';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { tradeCrop, tradeIcon, tradePicture } from './tradePhotos';
import type { SendInterest } from './useSendInterest';
import { workChoices, type WorkChoice } from './workNeeded';

/** "What do you need?": asked before the interest goes, of a business that does more than one kind of work. */
export function WorkNeededSheet({ interest }: { interest: SendInterest }) {
  const c = useColors();
  const { asking, isAsking, area, cancel, choose } = interest;
  // Kept with the business it was made for, so another business starts from its own trade.
  const [picked, setPicked] = useState<{ code: string; trade: string } | null>(null);
  if (!asking) return interest.blockedSheet;

  const choices = workChoices(asking);
  const chosen =
    choices.find(
      (choice) => picked?.code === asking.listingCode && choice.trade === picked.trade,
    ) ?? choices[0];
  const { isSending, error } = interest.of(asking.listingCode);
  const [main, ...others] = choices;
  const tile = (choice: WorkChoice) => ({
    choice,
    isOn: choice.trade === chosen.trade,
    onPress: () => setPicked({ code: asking.listingCode, trade: choice.trade }),
  });

  return (
    <>
      {interest.blockedSheet}
      <Sheet
        isVisible={isAsking}
        title="What do you need?"
        onClose={cancel}
        footer={
          <View style={styles.foot}>
            {error ? (
              <Text
                style={[textStyles.note, styles.centre, { color: c.danger }]}
                accessibilityRole="alert"
              >
                {error}
              </Text>
            ) : null}
            <Button
              label="Yes, I’m interested"
              isLoading={isSending}
              onPress={() => choose(chosen)}
            />
            <Text style={[textStyles.note, styles.centre, { color: c.muted }]}>
              Your phone number is not shared.
            </Text>
          </View>
        }
      >
        <Text style={[textStyles.body, { color: c.ink }]}>
          {asking.businessName} sees the work{area ? ' and your district' : ''}, never who you are.
        </Text>
        <View style={styles.grid} accessibilityRole="radiogroup">
          <MainTile {...tile(main)} />
          {others.map((choice) => (
            <SmallTile key={choice.trade} {...tile(choice)} />
          ))}
        </View>
      </Sheet>
    </>
  );
}

interface TileProps {
  choice: WorkChoice;
  isOn: boolean;
  onPress: () => void;
}

/** The business's main trade, the width of the sheet, with its picture. */
function MainTile({ choice, isOn, onPress }: TileProps) {
  const c = useColors();
  const picture = tradePicture(choice.trade);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={choice.label}
      accessibilityState={{ checked: isOn }}
      style={({ pressed }) => [
        styles.tile,
        styles.main,
        {
          backgroundColor: isOn ? c.servicesPale : c.page,
          borderColor: isOn ? c.ink : c.controlLine,
        },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[textStyles.heading, styles.mainWords, { color: c.ink }]}>{choice.label}</Text>
      <View style={styles.mainArt}>
        <Photo
          source={picture}
          crop={tradeCrop(picture)}
          fallbackIcon={tradeIcon(choice.trade)}
          iconSize={44}
          emptyColor={c.servicesPale}
        />
      </View>
      {isOn ? <Tick /> : null}
    </Pressable>
  );
}

/** Another service it does, two to a row. */
function SmallTile({ choice, isOn, onPress }: TileProps) {
  const c = useColors();
  const picture = tradePicture(choice.trade);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={choice.label}
      accessibilityState={{ checked: isOn }}
      style={({ pressed }) => [
        styles.tile,
        styles.small,
        {
          backgroundColor: isOn ? c.servicesPale : c.page,
          borderColor: isOn ? c.ink : c.controlLine,
        },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.art, { backgroundColor: c.servicesPale }]}>
        {picture === null ? (
          <Icon name={tradeIcon(choice.trade)} size={24} color={c.ink} />
        ) : (
          <Photo source={picture} crop={tradeCrop(picture)} />
        )}
      </View>
      <Text style={[textStyles.label, { color: c.ink }]}>{choice.label}</Text>
      {isOn ? <Tick /> : null}
    </Pressable>
  );
}

function Tick() {
  const c = useColors();
  return (
    <View style={[styles.tick, { backgroundColor: c.ink }]}>
      <Icon name="check" size={18} color={c.onInk} />
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    borderWidth: 1.5,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  main: { width: '100%', minHeight: 128 * scale, flexDirection: 'row' },
  mainWords: { flex: 1, alignSelf: 'center', padding: 16 },
  mainArt: { width: '53%' },
  small: {
    flexGrow: 1,
    flexBasis: '45%',
    // One left alone on its row is not stretched across it.
    maxWidth: '50%',
    minHeight: 118 * scale,
    justifyContent: 'space-between',
    gap: 12,
    padding: 12,
  },
  art: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.segment,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  tick: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  foot: { gap: 10 },
  centre: { textAlign: 'center' },
  pressed: { transform: [{ scale: 0.97 }] },
});
