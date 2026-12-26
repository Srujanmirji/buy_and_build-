import { useState } from 'react';
import { router } from 'expo-router';
import { Linking, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BuilderPage } from '@buybuild/contracts/types';
import { Section } from '@/features/estate/detail/parts';
import { goBack } from '@/features/estate/DetailHero';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { Button } from '@/features/ui/Button';
import { HeaderButton, ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StickyAction } from '@/features/ui/StickyAction';
import { ASSET_BASE_URL } from '@/lib/config';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { AskCard } from './AskCard';
import { PapersChecked } from './BuilderCards';
import { BuilderMark } from './BuilderMark';
import { builderPath, webAddress } from './builderSearch';
import { ProjectCardView } from './ProjectCardView';
import { ProjectEnquirySheet, useProjectEnquiry } from './ProjectEnquirySheet';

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
  const [chosen, setChosen] = useState(projects[0]?.projectCode ?? '');
  const about = projects.find((project) => project.projectCode === chosen);
  const enquiry = useProjectEnquiry(chosen);
  const website = webAddress(builder.website);
  const hasCount = projects.length > 0 && projects.length < MOST_PROJECTS;
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        leading="back"
        title="Builder"
        isPinned
        right={
          <HeaderButton
            icon="share"
            label="Share this builder"
            onPress={() =>
              void Share.share({
                message: `${builder.name} on Buy N Build: ${ASSET_BASE_URL}${builderPath(builder.slug)}`,
              })
            }
          />
        }
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.page,
          sides,
          { paddingBottom: 24 + (about ? 0 : bottomInset) },
        ]}
      >
        <View style={[styles.card, { backgroundColor: c.page }]}>
          <View style={styles.row}>
            <BuilderMark name={builder.name} logoUrl={builder.logoUrl} size={68} fill={c.tint} />
            <View style={styles.grow}>
              <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
                {builder.name}
              </Text>
              {builder.establishedYear ? (
                <Text
                  style={[textStyles.note, { color: c.muted }]}
                >{`Building since ${builder.establishedYear}`}</Text>
              ) : null}
              {builder.isVerified ? <PapersChecked /> : null}
            </View>
          </View>
          {hasCount ? (
            <View style={[styles.figure, { borderColor: c.line }]} accessible>
              <Text style={[textStyles.title, { color: c.ink }]}>{projects.length}</Text>
              <Text style={[textStyles.note, { color: c.muted }]}>
                {projects.length === 1 ? 'Project selling now' : 'Projects selling now'}
              </Text>
            </View>
          ) : null}
        </View>

        {builder.description || website ? (
          <Section title="About them" gap={4}>
            <View style={styles.about}>
              {builder.description ? (
                <View style={styles.words}>
                  <Text style={[textStyles.body, { color: c.ink }]} selectable>
                    {builder.description}
                  </Text>
                  <Text style={[textStyles.note, { color: c.muted }]}>
                    In the words of the builder.
                  </Text>
                </View>
              ) : null}
              {website ? (
                <Button
                  label="Website"
                  variant="soft"
                  size="small"
                  icon="external"
                  accessibilityHint="Opens in your browser"
                  onPress={() => void Linking.openURL(website)}
                />
              ) : null}
            </View>
          </Section>
        ) : null}

        <View style={styles.projects}>
          <SectionTitle title="Selling now" />
          {projects.length === 0 ? (
            <Text style={[textStyles.body, { color: c.muted }]}>
              No live projects from this builder right now.
            </Text>
          ) : null}
          {projects.map((project) => (
            <ProjectCardView key={project.projectCode} project={project} />
          ))}
          {/* None to show, or as many as one answer holds: the list has the rest. */}
          {hasCount ? null : (
            <Button
              label="See all projects"
              variant="secondary"
              onPress={() =>
                router.dismissTo(
                  about
                    ? { pathname: '/projects', params: { builder: builder.slug } }
                    : '/projects',
                  { withAnchor: true },
                )
              }
            />
          )}
        </View>

        {about ? (
          <AskCard
            title="Ask a question"
            words="Asking is free. To call, open a project and reveal the number."
            projects={projects}
            chosen={chosen}
            onChoose={setChosen}
          />
        ) : null}
        <View style={styles.report}>
          <ReportOrBlock subject={{ kind: 'builder', code: builder.slug }} onBlocked={goBack} />
        </View>
      </ScrollView>
      {about ? (
        <StickyAction>
          <Button
            label="Ask a question"
            accessibilityLabel={`Ask a question about ${about.name}`}
            onPress={enquiry.open}
          />
        </StickyAction>
      ) : null}
      {about ? <ProjectEnquirySheet key={chosen} enquiry={enquiry} project={about} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingTop: 14 },
  grow: { flex: 1 },
  card: { padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  figure: { marginTop: 14, paddingTop: 12, borderTopWidth: 1 },
  about: { gap: 12, alignItems: 'flex-start' },
  words: { gap: 6 },
  projects: { marginTop: 20, gap: 12 },
  report: { marginTop: 12, flexDirection: 'row', justifyContent: 'center' },
});
