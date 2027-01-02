import { StyleSheet, Text } from 'react-native';
import type { ProfessionalProfile } from '@buybuild/contracts/types';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { spoken } from './expertSearch';

/** What an expert or a business says it is qualified in, and the languages it speaks. */
export function QualificationsCard({ profile }: { profile: ProfessionalProfile }) {
  const c = useColors();
  const languages = spoken(profile.languages);
  if (!profile.credentials && !languages) return null;
  return (
    <OverlapCard>
      <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
        {profile.credentials ? 'Qualifications' : 'Languages'}
      </Text>
      {profile.credentials ? (
        <Text style={[textStyles.body, styles.under, { color: c.ink }]} selectable>
          {profile.credentials}
        </Text>
      ) : null}
      <Text style={[textStyles.note, { color: c.muted }]}>As stated by the professional</Text>
      {languages ? (
        <Text style={[textStyles.body, styles.under, { color: c.ink }]}>
          <Text style={textStyles.label}>Speaks</Text> {languages}
        </Text>
      ) : null}
    </OverlapCard>
  );
}

const styles = StyleSheet.create({ under: { marginTop: 8 } });
