import { router } from 'expo-router';
import { Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BuilderPage, ProjectCard } from '@buybuild/contracts/types';
import { goBack } from '@/features/estate/DetailHero';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { Button } from '@/features/ui/Button';
import { CountTiles } from '@/features/ui/CountTiles';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Photo } from '@/features/ui/Photo';
import { PhotoLabel } from '@/features/ui/PhotoLabel';
import { PhotoTop } from '@/features/ui/PhotoTop';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { API_BASE_URL, ASSET_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { VerifiedBuilder } from './BuilderCards';
import { BuilderMark } from './BuilderMark';
import { builderPath, webAddress } from './builderSearch';
import { ProjectEnquirySheet, useProjectEnquiry } from './ProjectEnquirySheet';
import { projectPath } from './projectLink';
import { projectWords } from './projectWords';

/** Height over width of the opening photo. */
const HERO_RATIO = 392 / 412;
/** The server sends this many projects at most, so a full answer is not a count. */
const MOST_PROJECTS = 60;

/**
 * A builder and their live projects. No number is here: it is revealed on a
 * project's page. Give this a `key` of the builder's slug.
 */
export function BuilderDetail({ builder, projects }: BuilderPage) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const { isScrolled, scrolling } = useScrolled();
  const first = projects[0];
  // The one "Ask about" button on the page is the first project's.
  const enquiry = useProjectEnquiry(first?.projectCode ?? '');
  const website = webAddress(builder.website);
  const lead = projects.find((project) => project.coverImageUrl);
  const tiles = [
    ...(builder.establishedYear
      ? [{ value: builder.establishedYear, label: 'Building since' }]
      : []),
    ...(projects.length > 0 && projects.length < MOST_PROJECTS
      ? [
          {
            value: projects.length,
            label: projects.length === 1 ? 'Live project' : 'Live projects',
          },
        ]
      : []),
  ];
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    <View style={styles.screen}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 32 + bottomInset }}
        {...scrolling}
      >
        <PhotoTop
          photo={imageUri(lead?.coverImageUrl, API_BASE_URL)}
          ratio={HERO_RATIO}
          noPhotoLabel="No photos yet"
          corner={lead ? <PhotoLabel label={lead.name} /> : null}
          isCornerLeft
          top={
            <>
              <RoundIconButton icon="chevronLeft" label="Back" onPress={goBack} />
              <View style={styles.grow} />
              <RoundIconButton
                icon="share"
                label="Share this builder"
                onPress={() =>
                  void Share.share({
                    message: `${builder.name} on Buy N Build: ${ASSET_BASE_URL}${builderPath(builder.slug)}`,
                  })
                }
              />
            </>
          }
        />
        <View style={sides}>
          <OverlapCard lift={56}>
            <View style={styles.card}>
              <View style={styles.row}>
                <BuilderMark
                  name={builder.name}
                  logoUrl={builder.logoUrl}
                  size={84}
                  fill={c.properties}
                />
                <View style={styles.grow}>
                  <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
                    {builder.name}
                  </Text>
                  {builder.isVerified ? <VerifiedBuilder /> : null}
                </View>
              </View>
              {builder.description ? (
                <Text style={[textStyles.body, { color: c.ink }]} selectable>
                  {builder.description}
                </Text>
              ) : null}
              {tiles.length > 0 ? <CountTiles tiles={tiles} highlight={0} size="large" /> : null}
              {website ? (
                <Button
                  label="Website"
                  variant="secondary"
                  icon="external"
                  accessibilityHint="Opens in your browser"
                  onPress={() => void Linking.openURL(website)}
                />
              ) : null}
            </View>
          </OverlapCard>

          <Text
            style={[textStyles.titleSmall, styles.heading, { color: c.ink }]}
            accessibilityRole="header"
          >
            Live projects
          </Text>
          <Text style={[textStyles.bodySmall, styles.note, { color: c.muted }]}>
            {first
              ? 'Asking a question is free. To call, open the project and reveal the number.'
              : 'No live projects from this builder right now.'}
          </Text>
          <View style={styles.projects}>
            {projects.map((project, index) => (
              <Project
                key={project.projectCode}
                project={project}
                onAsk={index === 0 ? enquiry.open : undefined}
              />
            ))}
            {/* None to show, or as many as one answer holds: the list has the rest. */}
            {first && projects.length < MOST_PROJECTS ? null : (
              <Button
                label="See all projects"
                variant="secondary"
                onPress={() =>
                  router.dismissTo(
                    first
                      ? { pathname: '/projects', params: { builder: builder.slug } }
                      : '/projects',
                    { withAnchor: true },
                  )
                }
              />
            )}
          </View>
          <View style={styles.report}>
            <ReportOrBlock subject={{ kind: 'builder', code: builder.slug }} onBlocked={goBack} />
          </View>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
      {first ? <ProjectEnquirySheet enquiry={enquiry} project={first} /> : null}
    </View>
  );
}

function Project({ project, onAsk }: { project: ProjectCard; onAsk?: () => void }) {
  const c = useColors();
  const words = projectWords(project);
  const cover = imageUri(project.coverImageUrl, API_BASE_URL);
  return (
    <View style={[styles.project, { borderColor: c.line }]}>
      <Pressable
        onPress={() => router.push(projectPath(project.projectCode))}
        accessibilityRole="button"
        accessibilityLabel={[words.price, project.name, words.facts, words.place, words.possession]
          .filter(Boolean)
          .join(', ')}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={styles.thumb}>
          <Photo
            source={cover}
            fallbackIcon="floors"
            iconSize={36}
            emptyLabel="No photo yet"
            emptyColor={c.propertiesPale}
          />
        </View>
        <View style={styles.grow}>
          <Text style={[textStyles.heading, { color: c.ink }]}>{words.price}</Text>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{project.name}</Text>
          <Text style={[textStyles.note, { color: c.ink }]}>{words.facts}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>{words.place}</Text>
          {words.possession ? (
            <Text style={[textStyles.note, { color: c.muted }]}>{words.possession}</Text>
          ) : null}
        </View>
      </Pressable>
      {onAsk ? <Button label={`Ask about ${project.name}`} onPress={onAsk} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  grow: { flex: 1 },
  card: { padding: 2, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  heading: { marginTop: 36 },
  note: { marginTop: 6 },
  projects: { marginTop: 14, gap: 12 },
  project: {
    padding: 14,
    gap: 14,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  thumb: {
    width: 112 * scale,
    height: 112 * scale,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  report: { marginTop: 24 },
  pressed: { opacity: 0.75 },
});
