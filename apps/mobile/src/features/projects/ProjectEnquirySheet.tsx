import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ProjectCard } from '@buybuild/contracts/types';
import { NoteCard } from '@/features/estate/NoteCard';
import { EnquirySheet, useEnquiry, type Enquiry } from '@/features/reveals/EnquirySheet';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { Icon } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Photo } from '@/features/ui/Photo';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { radius, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { projectPath } from './projectLink';
import { factsLine } from './projectPage';
import { projectListParams } from './projectSearch';
import { projectWords } from './projectWords';
import { useProjects } from './useProjects';

/** A written question to the builder. See `useEnquiry`. */
export const useProjectEnquiry = (projectCode: string) => useEnquiry('project', projectCode);

export function ProjectEnquirySheet({
  enquiry,
  project,
}: {
  enquiry: Enquiry;
  project: ProjectCard;
}) {
  const c = useColors();
  const builder = project.builderName;
  const cover = imageUri(project.coverImageUrl, API_BASE_URL);

  return (
    <EnquirySheet
      enquiry={enquiry}
      title={`Ask ${builder}`}
      sentTitle="Enquiry sent"
      photo={cover}
      about={
        <>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{project.name}</Text>
          <Text style={[textStyles.note, { color: c.ink }]}>
            {factsLine({ ...project, configurations: [], city: '' })}
          </Text>
        </>
      }
      fieldLabel="Your question"
      sendLabel="Send enquiry"
      sharing={`Sending shares your name and phone number with ${builder} so their team can call you back. It does not use a free reveal.`}
      sent={<Sent project={project} cover={cover} question={enquiry.sentMessage} onClose={enquiry.close} />}
    />
  );
}

/** What is worth asking when the builder rings back. */
const ASK_ABOUT = [
  'Full price with parking and registration',
  'What you get back if the keys come late',
  'Which banks give loans here',
];
const OTHERS_SHOWN = 2;

/** Who has the question, the question itself, and what to do until they call (board ProjectAsked). */
function Sent({
  project,
  cover,
  question,
  onClose,
}: {
  project: ProjectCard;
  cover: string | null;
  question: string;
  onClose: () => void;
}) {
  const c = useColors();
  const title = `${project.builderName} has your question`;
  const words = 'It went with your name and number. Their team will call you back.';
  useAnnounce(`${title}. ${words}`);
  const others = useProjects(project.city, true)
    .data?.items.filter((item) => item.projectCode !== project.projectCode)
    .slice(0, OTHERS_SHOWN);
  const leave = (go: () => void) => {
    onClose();
    go();
  };
  return (
    <View>
      <HousePanel look="good" icon="check" title={title} message={words} />
      <OverlapCard>
        <Text style={[textStyles.note, { color: c.muted }]}>You asked</Text>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{question}</Text>
        <View style={[styles.about, { borderColor: c.line }]}>
          <Thumb photo={cover} />
          <Text style={[textStyles.rowTitle, styles.grow, { color: c.ink }]}>{project.name}</Text>
          <Badge label="Sent" tone="good" />
        </View>
      </OverlapCard>
      <OverlapCard>
        <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
          When they call, ask about
        </Text>
        {ASK_ABOUT.map((line, index) => (
          <View key={line} style={styles.line}>
            <View style={[styles.number, { backgroundColor: c.tint }]}>
              <Text style={[textStyles.noteStrong, { color: c.ink }]}>{index + 1}</Text>
            </View>
            <Text style={[textStyles.body, styles.grow, { color: c.ink }]}>{line}</Text>
          </View>
        ))}
      </OverlapCard>
      <View style={styles.tip}>
        <NoteCard icon="rupee" title="No need to pay today" message="Visit the site and read the papers first." />
      </View>
      <View style={styles.more}>
        <SectionTitle
          title="See these too"
          action={{
            accessibilityLabel: 'See more projects',
            onPress: () =>
              leave(() =>
                router.dismissTo(
                  { pathname: '/projects', params: projectListParams(project.city) },
                  { withAnchor: true },
                ),
              ),
          }}
        />
        {others && others.length > 0 ? (
          <OverlapCard>
            {others.map((item) => {
              const { price, place } = projectWords(item);
              return (
                <Pressable
                  key={item.projectCode}
                  onPress={() => leave(() => router.push(projectPath(item.projectCode)))}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.name}, ${price}, ${place}`}
                  style={({ pressed }) => [styles.other, pressed && styles.pressed]}
                >
                  <Thumb photo={imageUri(item.coverImageUrl, API_BASE_URL)} />
                  <View style={styles.grow}>
                    <Text style={[textStyles.rowTitle, { color: c.ink }]}>{item.name}</Text>
                    <Text style={[textStyles.note, { color: c.muted }]}>{`${price}, ${place}`}</Text>
                  </View>
                  <Icon name="chevronRight" size={18} color={c.muted} />
                </Pressable>
              );
            })}
          </OverlapCard>
        ) : null}
      </View>
      <View style={styles.actions}>
        <Button label="Done" onPress={onClose} />
        <Button
          label="My questions"
          variant="secondary"
          onPress={() => leave(() => router.dismissTo('/(properties)/(account)/my-enquiries', { withAnchor: true }))}
        />
      </View>
    </View>
  );
}

function Thumb({ photo }: { photo: string | null }) {
  const c = useColors();
  return (
    <View style={styles.thumb}>
      <Photo source={photo} fallbackIcon="floors" iconSize={24} emptyColor={c.tint} />
    </View>
  );
}

const styles = StyleSheet.create({
  about: { marginTop: 12, paddingTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1 },
  thumb: { width: 52, height: 52, borderRadius: radius.control, borderCurve: 'continuous', overflow: 'hidden' },
  grow: { flex: 1 },
  line: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  number: { minWidth: 26, minHeight: 26, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  tip: { marginTop: 12 },
  more: { marginTop: 20 },
  other: { minHeight: 48, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  actions: { marginTop: 16, gap: 10 },
  pressed: { opacity: 0.75 },
});
