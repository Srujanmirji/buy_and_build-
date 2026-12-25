import { router } from 'expo-router';
import { ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PublicProject } from '@buybuild/contracts/types';
import { AllPhotos, goBack } from '@/features/estate/DetailHero';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { useContact } from '@/features/reveals/useContact';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { PhotoTop } from '@/features/ui/PhotoTop';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { API_BASE_URL, ASSET_BASE_URL } from '@/lib/config';
import { displayMaxScale, pageEdge, radius, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { ProjectEnquirySheet, useProjectEnquiry } from './ProjectEnquirySheet';
import { factsLine, projectPhotos, projectShareMessage, talkWords } from './projectPage';
import { ProjectRevealSheet } from './ProjectRevealSheet';
import { ListedHomes, Location, ReraAndBuilder } from './ProjectPlaceSections';
import { About, BuildingStage, FloorPlans, Units } from './ProjectSections';
import { projectWords } from './projectWords';

/** Height over width of the opening photo. */
const HERO_RATIO = 420 / 412;

/**
 * A project's page: its photo, price range and stage, the unit types, the way
 * to talk to the builder, then what was said about it.
 *
 * The number is never in the project: `useContact` asks for it, and only when
 * the buyer does (project rule). Give this a `key` of the project's code.
 */
export function ProjectDetail({ project }: { project: PublicProject }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { fontScale, width } = useWindowDimensions();
  const { isScrolled, scrolling } = useScrolled();
  const contact = useContact('project', project.projectCode);
  const enquiry = useProjectEnquiry(project.projectCode);
  const isRevealed = contact.revealed !== undefined;
  const builder = project.builder.name;

  const photos = projectPhotos(project.media, 'photo', API_BASE_URL);
  const plans = projectPhotos(project.media, 'floor_plan', API_BASE_URL);
  const openViewer = (index: number, isPlans = false) =>
    router.push({
      pathname: '/photos/[code]',
      params: {
        code: project.projectCode,
        project: '1',
        index: String(index),
        ...(isPlans ? { plans: '1' } : null),
      },
    });
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    <View style={styles.screen}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.page}
        {...scrolling}
      >
        <PhotoTop
          photo={photos[0]?.uri ?? null}
          ratio={HERO_RATIO}
          status="New project"
          noPhotoLabel="No photos yet"
          photoLabel={`Open photo gallery, ${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}`}
          onPressPhoto={photos.length > 0 ? () => openViewer(0) : undefined}
          corner={photos.length > 0 ? <AllPhotos onPress={() => openViewer(0)} /> : null}
          top={
            <>
              <RoundIconButton icon="chevronLeft" label="Back" onPress={goBack} />
              <View style={styles.gap} />
              <RoundIconButton
                icon="share"
                label="Share this project"
                onPress={() =>
                  void Share.share({ message: projectShareMessage(project, ASSET_BASE_URL) })
                }
              />
            </>
          }
        />
        <View style={[styles.intro, sides]}>
          <Text
            style={[textStyles.display, { color: c.ink }]}
            maxFontSizeMultiplier={displayMaxScale}
          >
            {projectWords(project).price}
          </Text>
          <Text
            style={[textStyles.heading, styles.name, { color: c.ink }]}
            accessibilityRole="header"
          >
            {project.name}
          </Text>
          <Text style={[textStyles.body, { color: c.ink }]}>{factsLine(project)}</Text>
          {project.isReraVerified ? (
            <View style={[styles.rera, { backgroundColor: c.propertiesPale }]}>
              <Icon name="check" size={18} color={c.ink} />
              <Text style={[textStyles.noteStrong, styles.shrink, { color: c.ink }]}>
                RERA registered
              </Text>
            </View>
          ) : null}
        </View>
        <View style={sides}>
          <BuildingStage project={project} />
          <Units units={project.configurations} />
          <View style={[styles.talk, { backgroundColor: c.propertiesPale }]}>
            <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
              Talk to {builder}
            </Text>
            <Text style={[textStyles.bodySmall, { color: c.ink }]}>
              {talkWords(contact.state, isRevealed)}
            </Text>
          </View>
          <About project={project} />
          <FloorPlans plans={plans} onOpen={(index) => openViewer(index, true)} />
          <ReraAndBuilder project={project} />
          <Location project={project} />
          <ListedHomes codes={project.listingCodes} />
          <View style={styles.report}>
            <ReportOrBlock
              subject={{ kind: 'project', code: project.projectCode }}
              onBlocked={goBack}
            />
          </View>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />

      <StickyAction>
        <View style={fontScale > stackFromScale ? styles.stacked : styles.buttons}>
          <View style={fontScale > stackFromScale ? null : styles.button}>
            <Button label="Ask a question" variant="secondary" onPress={enquiry.open} />
          </View>
          <View style={fontScale > stackFromScale ? null : styles.button}>
            <Button
              label={isRevealed ? 'Show number' : 'Reveal number'}
              // Narrower than this the words need the icon's room; the line under the buttons says it is locked.
              icon={width / fontScale < 385 ? undefined : isRevealed ? 'phone' : 'lock'}
              isLoading={contact.state.kind === 'loading'}
              onPress={contact.open}
            />
          </View>
        </View>
        {isRevealed ? null : (
          <Text style={[textStyles.caption, styles.locked, { color: c.muted }]}>
            The builder’s number is locked
          </Text>
        )}
      </StickyAction>

      <ProjectRevealSheet contact={contact} name={builder} />
      <ProjectEnquirySheet enquiry={enquiry} project={project} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 24 },
  gap: { flex: 1 },
  intro: { paddingTop: 6 },
  name: { marginTop: 6 },
  rera: {
    alignSelf: 'flex-start',
    marginTop: 14,
    minHeight: 32,
    paddingLeft: 8,
    paddingRight: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radius.badge,
    borderCurve: 'continuous',
  },
  shrink: { flexShrink: 1 },
  talk: {
    marginTop: 32,
    padding: 18,
    gap: 6,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  report: { marginTop: 24, flexDirection: 'row', justifyContent: 'center' },
  buttons: { flexDirection: 'row', gap: 12 },
  stacked: { gap: 8 },
  // From its own words, so the longer one gets the wider half.
  button: { flexGrow: 1, flexShrink: 1 },
  locked: { marginTop: 8, textAlign: 'center' },
});
