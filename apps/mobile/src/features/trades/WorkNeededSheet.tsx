import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { KindChips } from './KindChips';
import type { SendInterest } from './useSendInterest';
import { workChoices } from './workNeeded';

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
        <View accessibilityRole="radiogroup">
          <KindChips
            kinds={choices.map(({ trade, label }) => ({ slug: trade, label }))}
            role="radio"
            isOn={(trade) => trade === chosen.trade}
            onPress={(trade) => setPicked({ code: asking.listingCode, trade })}
          />
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  foot: { gap: 10 },
  centre: { textAlign: 'center' },
});
