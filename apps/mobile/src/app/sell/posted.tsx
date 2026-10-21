import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

/**
 * What happened, and the reference for it.
 *
 * Deliberately says "live now, checked after" rather than "submitted for
 * review": a queue that does not exist is a worse promise than the truth.
 */
export default function Posted() {
  const { code } = useLocalSearchParams<{ code?: string }>();

  return (
    <View style={styles.page}>
      <Stack.Screen options={{ headerShown: true, title: 'Posted' }} />

      <Text style={styles.title}>It is live</Text>
      {code ? <Text style={styles.code}>{code}</Text> : null}

      <Text style={styles.body}>
        Your listing is on the marketplace now. It is checked afterwards rather than before, and
        if it is taken down you will be told why.
      </Text>

      <Pressable style={styles.button} onPress={() => router.replace('/sell')} accessibilityRole="button">
        <Text style={styles.buttonText}>List something else</Text>
      </Pressable>

      <Pressable onPress={() => router.replace('/')} accessibilityRole="button">
        <Text style={styles.link}>Back to materials</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 24, paddingTop: 60, gap: 10, backgroundColor: '#f8fafc' },
  title: { fontSize: 28, fontWeight: '800', color: '#0f172a' },
  code: { fontSize: 14, fontWeight: '700', color: '#475569' },
  body: { fontSize: 13, color: '#64748b', lineHeight: 20, marginTop: 4 },
  button: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  link: { color: '#475569', fontWeight: '700', fontSize: 13, textAlign: 'center', paddingVertical: 14 },
});
