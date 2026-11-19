import { StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { Icon } from '@/features/ui/Icon';
import { colors, fonts, radius } from '@/lib/theme';
import { sellerBadge, type SellerBadgeKind } from './listingDisplay';

/** The website's badge colours (properties.css, .property-seller-badge). */
const LOOK: Record<SellerBadgeKind, { background: string; line: string; ink: string }> = {
  owner: { background: colors.actionPale, line: colors.badgeOwnerLine, ink: colors.actionText },
  owner_verified: { background: colors.badgeAgentBg, line: colors.badgeAgentLine, ink: colors.badgeAgentInk },
  agent_verified: { background: colors.badgeAgentBg, line: colors.badgeAgentLine, ink: colors.badgeAgentInk },
  bnb_verified_agent: { background: colors.badgeBnbBg, line: colors.badgeBnbLine, ink: colors.badgeBnbInk },
  agent: { background: colors.surface, line: colors.border, ink: colors.muted },
  builder: { background: colors.surface, line: colors.border, ink: colors.muted },
};

/** Who posted it, as the website's pill: a shield only for what was checked. */
export function SellerBadge({ listing }: { listing: PublicListing }) {
  const badge = sellerBadge(listing);
  if (!badge) return null;
  const look = LOOK[badge.kind];

  return (
    <View style={[styles.pill, { backgroundColor: look.background, borderColor: look.line }]}>
      <Icon name={badge.isVerified ? 'shield' : 'user'} size={14} color={look.ink} />
      <Text style={[styles.text, { color: look.ink }]} numberOfLines={1}>
        {badge.label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  text: { fontSize: 12, fontFamily: fonts.bold },
});
