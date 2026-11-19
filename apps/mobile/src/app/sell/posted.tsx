import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius } from '@/lib/theme';

/**
 * What happened, and the reference for it.
 *
 * Deliberately says "live now, checked after" rather than "submitted for
 * review": a queue that does not exist is a worse promise than the truth.
 */
export default function Posted() {
  const { code, missing } = useLocalSearchParams<{ code?: string; missing?: string }>();
  const missingCount = Number(missing) || 0;

  return (
    <View style={styles.page}>
      <Stack.Screen options={{ headerShown: true, title: 'Posted' }} />

      <Text style={styles.title}>It is live</Text>
      {code ? <Text style={styles.code}>{code}</Text> : null}
      {missingCount > 0 ? (
        <Text style={styles.body}>
          {missingCount === 1 ? 'One photo' : `${missingCount} photos`} did not upload. Add them from your listing on
          the website.
        </Text>
      ) : null}

      <Text style={styles.body}>
        Your listing is on the marketplace now. It is checked afterwards rather than before, and
        if it is taken down you will be told why.
      </Text>

      <Pressable style={styles.button} onPress={() => router.dismissTo('/sell')} accessibilityRole="button">
        <Text style={styles.buttonText}>List something else</Text>
      </Pressable>

      <Pressable onPress={() => router.dismissTo('/')} accessibilityRole="button">
        <Text style={styles.link}>Back to materials</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 24, paddingTop: 60, gap: 10, backgroundColor: colors.page },
  title: { fontSize: 28, fontFamily: fonts.heading, color: colors.ink },
  code: { fontSize: 14, fontFamily: fonts.bold, color: colors.muted },
  body: { fontSize: 13, fontFamily: fonts.regular, color: colors.muted, lineHeight: 20, marginTop: 4 },
  button: {
    backgroundColor: colors.action,
    borderRadius: radius.control,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  buttonText: { color: colors.onAction, fontFamily: fonts.bold, fontSize: 14 },
  link: { color: colors.muted, fontFamily: fonts.bold, fontSize: 13, textAlign: 'center', paddingVertical: 14 },
});
