import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { IconRow } from '@/features/account/IconRow';
import { NoteCard } from '@/features/account/NoteCard';
import { RowCard } from '@/features/account/RowCard';
import { ColourTop } from '@/features/auth/ColourTop';
import { Button } from '@/features/ui/Button';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { NumbersLeft } from './NumbersLeft';

/** Nothing on sale: what every account gets, and back to looking for a home. */
export function FreeDuringLaunch({ freeReveals, userId }: { freeReveals: number; userId: string | null }) {
  const c = useColors();
  return (
    <>
      <ColourTop leading="back" title="Nothing to pay right now" message="We have just opened, so Premium is not on sale yet." picture="engineerCut" />
      <View style={styles.sides}>
        {userId === null ? (
          <OverlapCard padding={16}>
            <Text style={[textStyles.note, { color: c.muted }]}>Everyone gets</Text>
            <Text style={[textStyles.heading, styles.count, { color: c.ink }]}>{`${freeReveals} owner numbers a month`}</Text>
            <Button label="Search homes" onPress={() => router.dismissTo('/properties')} />
          </OverlapCard>
        ) : (
          <NumbersLeft userId={userId} />
        )}
        <View style={styles.section}>
          <SectionTitle title="Also free" />
          <RowCard>
            <IconRow icon="heart" title="Save homes and searches" detail="As many as you like" />
            <IconRow icon="plus" title="Post your property" detail="Sell or rent it out" />
            <IconRow icon="pencil" title="Tell owners what you need" detail="And read their replies" />
            <IconRow icon="phone" title="Call a number again" detail="Any time" />
          </RowCard>
        </View>
        <View style={styles.note}>
          <NoteCard
            icon="bell"
            title="When Premium starts"
            message="You will see the price first. Nothing is ever charged unless you buy it."
          />
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  sides: { paddingHorizontal: pageEdge },
  count: { marginBottom: 14 },
  section: { marginTop: 20, gap: 10 },
  note: { marginTop: 12 },
});
