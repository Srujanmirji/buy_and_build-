import { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ColourTop } from '@/features/auth/ColourTop';
import { CityPicker } from '@/features/home/CityPicker';
import { useCity } from '@/features/home/useCity';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { AccountPerks } from './AccountPerks';
import { IconRow } from './IconRow';
import { OPENS_IN_BROWSER, openSitePage } from './legalLinks';
import { NoteCard } from './NoteCard';
import { RowCard } from './RowCard';

export interface AccountGuestProps {
  title: string;
  message: string;
  onSignIn: () => void;
  /** Just after deleting the account. */
  isDeleted?: boolean;
}

/** Account, signed out: what an account is for, and the way in. */
export function AccountGuest({ title, message, onSignIn, isDeleted = false }: AccountGuestProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  if (isDeleted) return <Deleted title={title} message={message} onSignIn={onSignIn} />;
  return (
    <View>
      <ColourTop title={title} message={message} picture="houseCut" />
      <View style={sides}>
        <OverlapCard>
          <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
            Sign in or join
          </Text>
          <Text style={[textStyles.body, styles.line, { color: c.muted }]}>Only your mobile number is needed.</Text>
          <Button label="Sign in" onPress={onSignIn} />
        </OverlapCard>
        <View style={styles.section}>
          <AccountPerks title="With an account you can" />
        </View>
      </View>
    </View>
  );
}

/** The city Home is about, changed from here. */
export function CityRow() {
  const { city, choose } = useCity();
  const [isPicking, setIsPicking] = useState(false);
  return (
    <>
      <IconRow icon="pin" title="City" detail={city.name} onPress={() => setIsPicking(true)} />
      <CityPicker
        isVisible={isPicking}
        chosen={city}
        onChoose={(next) => {
          setIsPicking(false);
          choose(next);
        }}
        onClose={() => setIsPicking(false)}
      />
    </>
  );
}

function Deleted({ title, message, onSignIn }: Omit<AccountGuestProps, 'isDeleted'>) {
  return (
    <View>
      <ScreenHeader title="You" />
      <View style={styles.deleted}>
        <HousePanel look="good" icon="check" title={title} message={message} isAlert>
          <Button label="Browse homes" onPress={() => router.push('/')} />
        </HousePanel>
        <SectionTitle title="Good to know" />
        <RowCard>
          <IconRow icon="home" title="You can still look around" detail="Homes, materials and workers are open to all" />
          <IconRow icon="user" title="Want to come back?" detail="Sign in with any number to start a new account" onPress={onSignIn} />
          <IconRow icon="receipt" title="Old bills" detail="Kept for tax, without your name" />
        </RowCard>
        <NoteCard icon="help" message="Something not right?" tone="plain">
          <TextLink label="Write to us" role="link" accessibilityHint={OPENS_IN_BROWSER} onPress={() => openSitePage('/support')} isAtEnd />
        </NoteCard>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { marginTop: 2, marginBottom: 14 },
  section: { marginTop: 20 },
  deleted: { paddingHorizontal: pageEdge, gap: 12 },
});
