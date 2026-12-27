import { ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ProfessionalDetail, ProfessionalProfile } from '@buybuild/contracts/types';
import { ProjectRevealSheet } from '@/features/projects/ProjectRevealSheet';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { useContact } from '@/features/reveals/useContact';
import { Figures } from '@/features/trades/Figures';
import { InterestSent } from '@/features/trades/InterestSent';
import { WorkNeededSheet } from '@/features/trades/WorkNeededSheet';
import { useSendInterest } from '@/features/trades/useSendInterest';
import { Button } from '@/features/ui/Button';
import { CutOut } from '@/features/ui/CutOut';
import { FactRows } from '@/features/ui/FactRows';
import { Icon, type IconName } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { ASSET_BASE_URL } from '@/lib/config';
import { displayMaxScale, pageEdge, radius, scale, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import {
  expertPath,
  expertPlace,
  otherSpecializations,
  roleNames,
  rolesOf,
  spoken,
} from './expertSearch';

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

  if (interest.sent)
    return (
      <InterestSent {...interest.sent} pageOf={provider.listingCode} onClose={interest.close} />
    );

  const roles = rolesOf(profile);
  const icon: IconName = roles[0]?.icon ?? 'briefcase';
  // The cut-out is somebody with a helmet and plans, so it stands only beside those who draw them.
  const isPlanner = roles.some((role) => ['civil', 'structural', 'architects'].includes(role.id));
  const names = roleNames(profile).join(', ');
  const place = expertPlace(provider);
  const { experienceYears: years, projectsCompleted: projects } = provider;
  const figures = [
    { value: years, label: years === 1 ? 'Year’s experience' : 'Years’ experience' },
    { value: projects, label: projects === 1 ? 'Project' : 'Projects' },
  ].filter((figure) => figure.value > 0);
  const chips = otherSpecializations(profile);
  const languages = spoken(profile.languages);
  const { isSending, error } = interest.of(provider.listingCode);
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const isStacked = fontScale > stackFromScale;
  const share = () =>
    void Share.share({
      message: `${provider.businessName} on Buy N Build: ${ASSET_BASE_URL}${expertPath(provider.listingCode)}`,
    });

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.page}
        {...scrolling}
      >
        <View
          style={[
            styles.hero,
            sides,
            {
              backgroundColor: c.tint,
              // iPhone insets the scroll view below the status bar already.
              paddingTop: (process.env.EXPO_OS === 'ios' ? 0 : insets.top) + 8,
            },
          ]}
        >
          <View style={styles.bar}>
            <RoundIconButton icon="chevronLeft" label="Back" onPress={onBack} />
            <RoundIconButton icon="share" label="Share this expert" onPress={share} />
          </View>
          <View style={styles.heroRow}>
            <View style={styles.heroWords}>
              {names ? (
                <Text style={[textStyles.noteStrong, { color: c.ink }]}>{names}</Text>
              ) : null}
              <Text
                style={[textStyles.display, { color: c.ink }]}
                accessibilityRole="header"
                maxFontSizeMultiplier={displayMaxScale}
              >
                {provider.businessName}
              </Text>
              <Text style={[textStyles.body, { color: c.ink }]}>{profile.headline}</Text>
              {place ? <Text style={[textStyles.body, { color: c.ink }]}>{place}</Text> : null}
            </View>
            {isStacked ? null : isPlanner ? (
              <View style={styles.person}>
                <CutOut name="engineerCut" height={256 * scale} />
              </View>
            ) : (
              <View style={[styles.mark, { backgroundColor: c.page }]}>
                <Icon name={icon} size={52} color={c.accent} />
              </View>
            )}
          </View>
        </View>
        <View style={sides}>
          {figures.length > 0 ? (
            <OverlapCard>
              <Figures figures={figures} />
            </OverlapCard>
          ) : null}

          {offerings.length > 0 ? (
            <OverlapCard>
              <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
                How they can help
              </Text>
              {offerings.map((offering) => (
                <View key={offering.id} style={styles.offering} accessible>
                  <Icon name={icon} size={21} color={c.accent} />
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
              <Text style={[textStyles.note, styles.under, { color: c.muted }]}>
                Prices are agreed directly with the professional.
              </Text>
            </OverlapCard>
          ) : null}

          {provider.about || chips.length > 0 ? (
            <OverlapCard>
              <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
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
                    <View key={chip} style={[styles.chip, { backgroundColor: c.surface }]}>
                      <Text style={[textStyles.captionStrong, { color: c.ink }]}>{chip}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </OverlapCard>
          ) : null}

          {profile.credentials || languages ? (
            <OverlapCard>
              <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
                Qualifications
              </Text>
              {profile.credentials ? (
                <Text style={[textStyles.body, styles.under, { color: c.ink }]} selectable>
                  {profile.credentials}
                </Text>
              ) : null}
              <Text style={[textStyles.note, { color: c.muted }]}>
                As stated by the professional
              </Text>
              {languages ? (
                <Text style={[textStyles.body, styles.under, { color: c.ink }]}>
                  <Text style={textStyles.label}>Speaks</Text> {languages}
                </Text>
              ) : null}
            </OverlapCard>
          ) : null}

          <OverlapCard>
            <FactRows facts={[{ label: 'Listing', value: provider.listingCode }]} />
            <View style={styles.report}>
              <Text style={[textStyles.body, styles.grow, { color: c.ink }]}>
                Something not right?
              </Text>
              <ReportOrBlock
                subject={{ kind: 'provider', code: provider.listingCode }}
                onBlocked={onBack}
              />
            </View>
          </OverlapCard>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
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
  hero: {
    overflow: 'hidden',
    borderBottomLeftRadius: radius.sheet,
    borderBottomRightRadius: radius.sheet,
    borderCurve: 'continuous',
  },
  bar: { flexDirection: 'row', justifyContent: 'space-between' },
  heroRow: { minHeight: 236 * scale, flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroWords: { flex: 1, gap: 4, paddingVertical: 20 },
  person: { width: 176 * scale, alignSelf: 'flex-end', marginRight: -10, marginTop: -30 },
  mark: {
    width: 112 * scale,
    height: 112 * scale,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  under: { marginTop: 8 },
  offering: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  chips: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  report: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 },
  buttons: { flexDirection: 'row', gap: 12 },
  stacked: { gap: 8 },
  note: { marginTop: 8, textAlign: 'center' },
});
