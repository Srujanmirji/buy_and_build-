import { ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ProfessionalDetail, ProfessionalProfile } from '@buybuild/contracts/types';
import { ProjectRevealSheet } from '@/features/projects/ProjectRevealSheet';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { useContact } from '@/features/reveals/useContact';
import { InterestSent } from '@/features/trades/InterestSent';
import { WorkNeededSheet } from '@/features/trades/WorkNeededSheet';
import { useSendInterest } from '@/features/trades/useSendInterest';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { CountTiles } from '@/features/ui/CountTiles';
import { CutOut } from '@/features/ui/CutOut';
import { Icon, type IconName } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { ASSET_BASE_URL } from '@/lib/config';
import { pageEdge, radius, scale, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import {
  expertPath,
  expertPlace,
  otherSpecializations,
  roleNames,
  rolesOf,
  spoken,
} from './expertSearch';

/** The card sits this far up into the tint. */
const LIFT = 56;

interface ExpertProfileProps extends ProfessionalDetail {
  profile: ProfessionalProfile;
  onBack: () => void;
}

/**
 * One expert's page, with the two ways the server lets a buyer reach them:
 * their number, revealed only when asked for, and "I'm interested". Both carry
 * this expert's own code. No ratings, prices or bookings. Give this a `key` of
 * the listing code.
 */
export function ExpertProfile({ provider, profile, offerings, onBack }: ExpertProfileProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const { isScrolled, scrolling } = useScrolled();
  const contact = useContact('provider', provider.listingCode);
  const interest = useSendInterest();

  if (interest.sent) return <InterestSent {...interest.sent} onClose={interest.close} />;

  const roles = rolesOf(profile);
  const icon: IconName = roles[0]?.icon ?? 'briefcase';
  // The cut-out is an engineer, so it stands only behind one.
  const isEngineer = roles.some((role) => role.id === 'civil' || role.id === 'structural');
  const names = roleNames(profile).join(', ');
  const place = expertPlace(provider);
  const { experienceYears: years, projectsCompleted: projects } = provider;
  const tiles = [
    { value: years, label: years === 1 ? 'Year’s experience' : 'Years’ experience' },
    { value: projects, label: projects === 1 ? 'Project' : 'Projects' },
  ].filter((tile) => tile.value > 0);
  const chips = otherSpecializations(profile);
  const languages = spoken(profile.languages);
  const { isSending, error } = interest.of(provider.listingCode);
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const isStacked = fontScale > stackFromScale;

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.page}
        {...scrolling}
      >
        <ScreenHeader
          tone="services"
          leading="back"
          onLeading={onBack}
          overlap={LIFT}
          right={
            <RoundIconButton
              icon="share"
              label="Share this expert"
              variant="onPhoto"
              onPress={() =>
                void Share.share({
                  message: `${provider.businessName} on Buy N Build: ${ASSET_BASE_URL}${expertPath(provider.listingCode)}`,
                })
              }
            />
          }
        >
          <View style={styles.hero}>
            {isEngineer ? (
              <CutOut name="engineerCut" height={260 * scale} />
            ) : (
              <View style={[styles.mark, { backgroundColor: c.services }]}>
                <Icon name={icon} size={64} color={c.ink} />
              </View>
            )}
          </View>
        </ScreenHeader>
        <View style={sides}>
          <OverlapCard lift={LIFT}>
            <View style={styles.card}>
              <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
                {provider.businessName}
              </Text>
              <Text style={[textStyles.label, { color: c.ink }]}>{profile.headline}</Text>
              {names ? <Text style={[textStyles.body, { color: c.ink }]}>{names}</Text> : null}
              {place ? (
                <Text style={[textStyles.bodySmall, { color: c.muted }]}>{place}</Text>
              ) : null}
              {provider.isVerified ? (
                <View style={styles.badge}>
                  <Badge label="Verified" tone="services" />
                </View>
              ) : null}
              {tiles.length > 0 ? (
                <View style={styles.tiles}>
                  <CountTiles tiles={tiles} tone="services" highlight={0} size="large" />
                </View>
              ) : null}
            </View>
          </OverlapCard>

          {offerings.length > 0 ? (
            <View style={styles.block}>
              <Text style={[textStyles.titleSmall, { color: c.ink }]} accessibilityRole="header">
                How they can help
              </Text>
              <View style={[styles.offerings, { borderColor: c.line }]}>
                {offerings.map((offering, index) => (
                  <View
                    key={offering.id}
                    style={[
                      styles.offering,
                      index > 0 && [styles.divided, { borderColor: c.line }],
                    ]}
                    accessible
                  >
                    <View style={[styles.tile, { backgroundColor: c.services }]}>
                      <Icon name={icon} size={24} color={c.ink} />
                    </View>
                    <View style={styles.grow}>
                      <Text style={[textStyles.rowTitle, { color: c.ink }]}>{offering.title}</Text>
                      {offering.inclusions ? (
                        <Text style={[textStyles.note, { color: c.muted }]}>
                          {offering.inclusions}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                ))}
              </View>
              <Text style={[textStyles.note, styles.under, { color: c.muted }]}>
                Prices are agreed directly with the professional.
              </Text>
            </View>
          ) : null}

          {provider.about || chips.length > 0 ? (
            <View style={styles.block}>
              <Text style={[textStyles.titleSmall, { color: c.ink }]} accessibilityRole="header">
                About
              </Text>
              {provider.about ? (
                <Text style={[textStyles.body, styles.under, { color: c.ink }]} selectable>
                  {provider.about}
                </Text>
              ) : null}
              {chips.length > 0 ? (
                <View style={styles.chips}>
                  {chips.map((chip) => (
                    <View key={chip} style={[styles.chip, { backgroundColor: c.servicesPale }]}>
                      <Text style={[textStyles.labelSmall, { color: c.ink }]}>{chip}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}

          {profile.credentials || languages ? (
            <View style={styles.block}>
              <Text style={[textStyles.titleSmall, { color: c.ink }]} accessibilityRole="header">
                Qualifications
              </Text>
              <View style={[styles.panel, { backgroundColor: c.servicesPale }]}>
                <View style={[styles.tile, { backgroundColor: c.services }]}>
                  <Icon name="book" size={24} color={c.ink} />
                </View>
                <View style={styles.grow}>
                  {profile.credentials ? (
                    <Text style={[textStyles.rowTitle, { color: c.ink }]} selectable>
                      {profile.credentials}
                    </Text>
                  ) : null}
                  <Text style={[textStyles.note, { color: c.ink }]}>
                    As stated by the professional
                  </Text>
                  {languages ? (
                    <Text style={[textStyles.note, styles.under, { color: c.ink }]}>
                      <Text style={textStyles.noteStrong}>Speaks</Text> {languages}
                    </Text>
                  ) : null}
                </View>
              </View>
            </View>
          ) : null}

          <View style={styles.report}>
            <ReportOrBlock
              subject={{ kind: 'provider', code: provider.listingCode }}
              onBlocked={onBack}
            />
          </View>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="services" />
      <WorkNeededSheet interest={interest} />

      <StickyAction>
        <View style={isStacked ? styles.stacked : styles.buttons}>
          <View style={isStacked ? null : styles.grow}>
            <Button
              label="Show number"
              variant="secondary"
              isLoading={contact.state.kind === 'loading'}
              onPress={contact.open}
            />
          </View>
          <View style={isStacked ? null : styles.grow}>
            <Button
              label="I’m interested"
              isLoading={isSending}
              onPress={() => interest.send(provider)}
            />
          </View>
        </View>
        <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>
          “I’m interested” tells them someone is interested, never who
        </Text>
        {error ? (
          <Text
            style={[textStyles.caption, styles.note, { color: c.danger }]}
            accessibilityRole="alert"
          >
            {error}
          </Text>
        ) : null}
      </StickyAction>

      <ProjectRevealSheet contact={contact} name={provider.businessName} kind="expert" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 24 },
  grow: { flex: 1 },
  hero: { alignItems: 'center', marginBottom: -24 },
  mark: {
    width: 128,
    height: 128,
    marginBottom: 32,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: { padding: 2, gap: 4 },
  badge: { alignSelf: 'flex-start', marginTop: 6 },
  tiles: { marginTop: 12 },
  block: { marginTop: 32 },
  under: { marginTop: 8 },
  offerings: {
    marginTop: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  offering: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 },
  divided: { borderTopWidth: 1 },
  tile: {
    width: 48,
    height: 48,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: { marginTop: 14, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.segment,
    borderCurve: 'continuous',
  },
  panel: {
    marginTop: 14,
    flexDirection: 'row',
    gap: 14,
    padding: 16,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  report: { marginTop: 24, flexDirection: 'row', justifyContent: 'center' },
  buttons: { flexDirection: 'row', gap: 12 },
  stacked: { gap: 8 },
  note: { marginTop: 8, textAlign: 'center' },
});
