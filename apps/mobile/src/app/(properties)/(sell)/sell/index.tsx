import { Stack, router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { colors, fonts, radius } from '@/lib/theme';

/**
 * The two things a person can put on the marketplace from the app.
 *
 * Materials are not here: the catalogue has no endpoint that creates a SKU,
 * for anybody. Those twelve rows are seeded, and adding a thirteenth is a
 * database write rather than a form.
 */
export default function Sell() {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.page}>
      <Stack.Screen options={{ headerShown: true, title: 'List something' }} />

      <Option
        title="A property"
        body="For sale or for rent. It goes live straight away, and is reviewed after."
        onPress={() => router.push('/sell/property')}
      />

      <Option
        title="Your business"
        body="Architects, plumbers, electricians and contractors. One listing per trade."
        onPress={() => router.push('/sell/service')}
      />

      <Option
        title="What you have listed"
        body="Everything you have posted, whether it is live, and any note from the reviewer."
        onPress={() => router.push('/sell/listed')}
      />

      <Text style={styles.muted}>
        Being listed is not being verified. A verified badge is something the team adds after
        checking, and nothing on these forms grants it.
      </Text>
    </ScrollView>
  );
}

function Option({ title, body, onPress }: { title: string; body: string; onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{body}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 12, backgroundColor: colors.page },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 16,
    gap: 4,
  },
  pressed: { backgroundColor: colors.surfaceDim },
  title: { fontSize: 16, fontFamily: fonts.bold, color: colors.ink },
  body: { fontSize: 13, fontFamily: fonts.regular, color: colors.muted, lineHeight: 19 },
  muted: { fontSize: 11, fontFamily: fonts.regular, color: colors.muted, lineHeight: 17, marginTop: 8 },
});
