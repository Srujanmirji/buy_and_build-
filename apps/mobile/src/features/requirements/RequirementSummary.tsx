import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { Badge } from '@/features/ui/Badge';
import { Icon } from '@/features/ui/Icon';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import {
  boardPlaces,
  postedOn,
  priceLine,
  requirementDetails,
  requirementTitle,
} from './requirementDisplay';
import { STATUS_WORDS, contactLine } from './requirementState';

const TONES = { open: 'good', closed: 'neutral', removed: 'danger' } as const;

/** What a buyer asked for, as their own cards show it: its state, the budget, the home, the details as tags. */
export function RequirementSummary({
  requirement,
  children,
}: {
  requirement: MyBuyerRequirement;
  /** Under the details, before the note about their number. */
  children?: ReactNode;
}) {
  const c = useColors();
  const { status, contactPreference, localities } = requirement;
  return (
    <View style={styles.summary}>
      <View style={styles.head}>
        <Badge label={STATUS_WORDS[status]} tone={TONES[status]} />
        <Text style={[textStyles.note, { color: c.muted }]}>
          Posted {postedOn(requirement.createdAt)}
        </Text>
      </View>
      <View>
        <Text style={[textStyles.price, { color: c.ink }]}>{priceLine(requirement)}</Text>
        <Text style={[textStyles.rowTitle, { color: c.ink }]} accessibilityRole="header">
          {requirementTitle(requirement)}
        </Text>
        {localities.length > 0 ? (
          <Text style={[textStyles.note, { color: c.muted }]}>
            {boardPlaces(requirement, false)}
          </Text>
        ) : null}
      </View>
      <DetailTags requirement={requirement} />
      {children}
      {status === 'removed' ? null : (
        <View style={styles.privacy}>
          <Icon
            name={contactPreference === 'share_phone' ? 'phone' : 'lock'}
            size={18}
            color={c.ink}
          />
          <Text style={[textStyles.noteStrong, styles.fill, { color: c.ink }]}>
            {contactLine(contactPreference)}
          </Text>
        </View>
      )}
    </View>
  );
}

/** "3 BHK", "Ready to move": what is asked of the property itself, on grey. */
export function DetailTags({
  requirement,
}: {
  requirement: Parameters<typeof requirementDetails>[0];
}) {
  const details = requirementDetails(requirement);
  if (details.length === 0) return null;
  return (
    <View style={styles.tags}>
      {details.map((detail) => (
        <Badge key={detail} label={detail} tone="neutral" />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { gap: 10 },
  head: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fill: { flex: 1 },
});
