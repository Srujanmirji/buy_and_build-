import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ExpertCard as Expert } from '@buybuild/contracts/types';
import type { SendInterest } from '@/features/trades/useSendInterest';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { expertPath, expertPlace, roleNames, rolesOf } from './expertSearch';

/** One expert in the list: who they are, and "I'm interested" sent with their own code. */
export function ExpertCard({ expert, interest }: { expert: Expert; interest: SendInterest }) {
  const c = useColors();
  const { provider, profile } = expert;
  const role = roleNames(profile)[0];
  const place = expertPlace(provider);
  const years = provider.experienceYears;
  const experience = years === 1 ? 'year’s experience' : 'years’ experience';
  const languages = profile.languages.join(', ');
  const { isSending, error } = interest.of(provider.listingCode);

  return (
    <View style={[styles.card, { borderColor: c.line, backgroundColor: c.page }]}>
      <Pressable
        onPress={() => router.push(expertPath(provider.listingCode))}
        accessibilityRole="button"
        accessibilityLabel={[
          provider.businessName,
          role,
          place,
          years > 0 ? `${years} ${experience}` : null,
          languages,
        ]
          .filter(Boolean)
          .join(', ')}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={[styles.tile, { backgroundColor: c.services }]}>
          <Icon name={rolesOf(profile)[0]?.icon ?? 'briefcase'} size={44} color={c.ink} />
        </View>
        <View style={styles.words}>
          <Text style={[textStyles.heading, { color: c.ink }]}>{provider.businessName}</Text>
          {role ? <Text style={[textStyles.body, { color: c.ink }]}>{role}</Text> : null}
          {place ? <Text style={[textStyles.note, { color: c.muted }]}>{place}</Text> : null}
          {years > 0 || languages ? (
            <View style={[styles.facts, { backgroundColor: c.servicesPale }]}>
              {years > 0 ? (
                <Text style={[textStyles.note, { color: c.ink }]}>
                  <Text style={textStyles.noteStrong}>{years}</Text> {experience}
                </Text>
              ) : null}
              {languages ? (
                <Text style={[textStyles.note, { color: c.ink }]}>{languages}</Text>
              ) : null}
            </View>
          ) : null}
        </View>
      </Pressable>
      <Button
        label="I’m interested"
        variant="secondary"
        accessibilityLabel={`I’m interested in ${provider.businessName}`}
        isLoading={isSending}
        onPress={() => interest.send(provider)}
      />
      {error ? (
        <Text
          style={[textStyles.note, styles.error, { color: c.danger }]}
          accessibilityRole="alert"
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 12,
    gap: 12,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  row: { flexDirection: 'row', gap: 14 },
  tile: {
    width: 112 * scale,
    minHeight: 128 * scale,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1 },
  facts: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.segment,
    borderCurve: 'continuous',
  },
  error: { textAlign: 'center' },
  pressed: { opacity: 0.75 },
});
