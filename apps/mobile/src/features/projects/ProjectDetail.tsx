import { router } from 'expo-router';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PublicProject } from '@buybuild/contracts/types';
import { MediaPills } from '@/features/estate/detail/parts';
import { goBack } from '@/features/estate/DetailHero';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { useContact } from '@/features/reveals/useContact';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { PHOTO_LAP, PhotoTop } from '@/features/ui/PhotoTop';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { TextLink } from '@/features/ui/TextLink';
import { API_BASE_URL, ASSET_BASE_URL } from '@/lib/config';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { AskCard } from './AskCard';
import { builderPath } from './builderSearch';
import { ProjectEnquirySheet, useProjectEnquiry } from './ProjectEnquirySheet';
import { factsLine, projectPhotos, projectShareMessage, talkWords } from './projectPage';
import { ProjectRevealSheet } from './ProjectRevealSheet';
import { ListedHomes, Location, ReraAndBuilder } from './ProjectPlaceSections';
import { About, BuildingStage, FloorPlans, Units } from './ProjectSections';
import { projectWords } from './projectWords';
import { useMyProjects } from './useProjects';

const PAGE_END = 24;

/**
 * A project's page: its photo, name and price range, how far along it is, the
 * unit types, what was said about it, then the way to ask its builder.
 *
 * The number is never in the project: `useContact` asks for it, and only when
 * the buyer does (project rule). Give this a `key` of the project's code.
 */
export function ProjectDetail({ project, now }: { project: PublicProject; now: Date }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const { isScrolled, scrolling } = useScrolled();
  const contact = useContact('project', project.projectCode);
  const enquiry = useProjectEnquiry(project.projectCode);
  const isRevealed = contact.revealed !== undefined;
  const { state } = contact;
  const isOpened = isRevealed || (state.kind === 'can_reveal' && state.isFree);
  const builder = project.builder.name;
  // A check still loading or failed leaves contact offered: the server refuses an own reveal.
  const { user } = useSession();
  const mine = useMyProjects(user?.id ?? null).data;
  const isOwn = mine?.some((entry) => entry.projectCode === project.projectCode) ?? false;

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
  const pills = [
    ...(photos.length > 0
      ? [
          {
            label: `Photos ${photos.length}`,
            accessibilityLabel: `All photos, ${photos.length}`,
            onPress: () => openViewer(0),
          },
        ]
      : []),
    ...(plans.length > 0
      ? [
          {
            label: `Floor ${plans.length === 1 ? 'plan' : 'plans'} ${plans.length}`,
            accessibilityLabel: `All floor plans, ${plans.length}`,
            onPress: () => openViewer(0, true),
          },
        ]
      : []),
  ];
  const words = projectWords(project);
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    <View style={styles.screen}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        // Your own has no footer, which is what keeps the page's end clear of Android's own bar.
        contentContainerStyle={[styles.page, isOwn && { paddingBottom: PAGE_END + bottomInset }]}
        {...scrolling}
      >
        <PhotoTop
          photo={photos[0]?.uri ?? null}
          noPhotoLabel="No photos yet"
          photoLabel={`Open photo gallery, ${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}`}
          onPressPhoto={photos.length > 0 ? () => openViewer(0) : undefined}
          corner={pills.length > 0 ? <MediaPills pills={pills} /> : null}
          isCornerLeft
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
          <View style={[styles.name, { backgroundColor: c.page }]}>
            <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
              {project.name}
            </Text>
            <TextLink
              label={words.builder}
              accessibilityLabel={`${words.builder}. Opens the builder's page`}
              onPress={() => router.push(builderPath(project.builder.slug))}
            />
            <Text style={[textStyles.price, { color: c.ink }]}>{words.price}</Text>
            <Text style={[textStyles.body, { color: c.muted }]}>{factsLine(project)}</Text>
            <View style={styles.tags}>
              <Badge label="Posted by builder" tone="tint" />
              <Badge label={words.stage} tone="neutral" />
              {project.isReraVerified ? <Badge label="RERA registered" tone="good" /> : null}
            </View>
          </View>
          <BuildingStage project={project} />
          <Units units={project.configurations} />
          <FloorPlans plans={plans} onOpen={(index) => openViewer(index, true)} />
          <About project={project} />
          <ReraAndBuilder project={project} />
          <Location project={project} />
          <ListedHomes codes={project.listingCodes} now={now} />
          {isOwn ? (
            <AskCard title="Your project" words="This is your project, as buyers see it." />
          ) : (
            <>
              <AskCard title={`Ask ${builder}`} words={talkWords(state, isRevealed)} />
              <View style={styles.report}>
                <ReportOrBlock
                  subject={{ kind: 'project', code: project.projectCode }}
                  onBlocked={goBack}
                />
              </View>
            </>
          )}
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />

      {isOwn ? null : (
        <StickyAction
          secondary={
            <Button
              label={isOpened ? 'Show number' : 'Reveal number'}
              variant="secondary"
              isLoading={state.kind === 'loading'}
              onPress={contact.open}
            />
          }
        >
          <Button
            label="Ask builder"
            accessibilityLabel={`Ask builder, ${builder}`}
            onPress={enquiry.open}
          />
        </StickyAction>
      )}

      <ProjectRevealSheet contact={contact} name={builder} />
      <ProjectEnquirySheet enquiry={enquiry} project={project} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: PAGE_END },
  gap: { flex: 1 },
  // Over the foot of the photo.
  intro: { marginTop: -PHOTO_LAP },
  name: { padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  report: { marginTop: 12, flexDirection: 'row', justifyContent: 'center' },
});
