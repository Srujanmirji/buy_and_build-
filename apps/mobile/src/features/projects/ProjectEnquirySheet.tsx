import { useCallback, useEffect, useState } from 'react';
import { router, useFocusEffect, usePathname } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { ClipPath, Defs, Image as SvgImage, Path } from 'react-native-svg';
import type { ProjectCard } from '@buybuild/contracts/types';
import { BlockedNotice } from '@/features/account/BlockedNotice';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { Button } from '@/features/ui/Button';
import { housePath } from '@/features/ui/housePath';
import { HousePanel } from '@/features/ui/HousePanel';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { Sheet } from '@/features/ui/Sheet';
import { TextField } from '@/features/ui/TextField';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { useSession } from '@/lib/sessionContext';
import { radius, scale, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import {
  ENQUIRY_MAX,
  enquiryCount,
  enquiryProblem,
  holdQuestion,
  takeQuestion,
} from './projectEnquiry';
import { factsLine } from './projectPage';
import { projectListParams } from './projectSearch';
import { useSendProjectEnquiry } from './useProjects';

/** Long enough for sign-in to finish leaving: iPhone cannot present a sheet over a modal still closing. */
const REOPEN_DELAY_MS = 600;
const THUMB = 88 * scale;
/** The sent photo's house, as drawn: height and roof over its width. */
const HOUSE = { height: 224 / 372, roof: 80 / 372 };

/**
 * A written question to the builder. Signed out, the words are held while the
 * buyer signs in, the sheet comes back with them, and only another tap sends.
 */
export function useProjectEnquiry(projectCode: string) {
  const { user, signOutCount } = useSession();
  const path = usePathname();
  const send = useSendProjectEnquiry();
  const [isOpen, setOpen] = useState(false);
  // Stamped with the session's count: words typed before a sign-out are not shown after it.
  const [draft, setDraft] = useState({ text: '', at: signOutCount });
  const [problem, setProblem] = useState<string | null>(null);
  const [isRead, setRead] = useState(false);
  const message = draft.at === signOutCount ? draft.text : '';
  const { reset } = send;
  useEffect(() => reset, [reset, user?.id, projectCode]);

  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(() => {
        const held = takeQuestion(projectCode, signOutCount);
        if (held === null) return;
        setDraft({ text: held, at: signOutCount });
        setOpen(true);
      }, REOPEN_DELAY_MS);
      return () => clearTimeout(timer);
    }, [projectCode, signOutCount]),
  );

  return {
    isOpen,
    isSignedIn: user !== null,
    message,
    problem: problem ?? send.error?.message ?? '',
    isSending: send.isPending,
    isSent: user !== null && send.data !== undefined,
    open: () => {
      // An old refusal, or a question whose "sent" has been read, starts afresh.
      if (send.isError || isRead) {
        if (isRead) setDraft({ text: '', at: signOutCount });
        setRead(false);
        reset();
      }
      setOpen(true);
    },
    close: () => {
      // A failure has nowhere else to be seen, so the sheet stays until the send ends.
      if (send.isPending) return;
      setOpen(false);
      setProblem(null);
      // Not reset here: the sheet would turn back into the form as it slides away.
      if (send.isSuccess) setRead(true);
    },
    write: (text: string) => {
      setDraft({ text, at: signOutCount });
      setProblem(null);
    },
    submit: () => {
      const wrong = enquiryProblem(message);
      if (wrong) return setProblem(wrong);
      if (!user) {
        holdQuestion({ code: projectCode, message, signOutCount });
        setOpen(false);
        router.push(`/auth?next=${encodeURIComponent(path)}`);
        return;
      }
      send.mutate({ projectCode, message: message.trim() });
    },
  };
}

export function ProjectEnquirySheet({
  enquiry,
  project,
}: {
  enquiry: ReturnType<typeof useProjectEnquiry>;
  project: ProjectCard;
}) {
  const c = useColors();
  const { isOpen, isSent, problem, message } = enquiry;
  const builder = project.builderName;
  const cover = imageUri(project.coverImageUrl, API_BASE_URL);
  useAnnounce(isOpen ? problem : '');
  const block = useAccountBlock();

  return (
    <Sheet
      isVisible={isOpen}
      title={isSent ? 'Enquiry sent' : `Ask ${builder}`}
      onClose={enquiry.close}
      footer={
        isSent || block ? undefined : (
          <Button
            label={enquiry.isSignedIn ? 'Send enquiry' : 'Sign in to send'}
            onPress={enquiry.submit}
            isLoading={enquiry.isSending}
          />
        )
      }
    >
      {block ? (
        <BlockedNotice block={block} onLeave={enquiry.close} />
      ) : isSent ? (
        <Sent project={project} cover={cover} onClose={enquiry.close} />
      ) : (
        <View style={styles.form}>
          <View style={[styles.about, { backgroundColor: c.propertiesPale }]}>
            <View style={[styles.thumb, { backgroundColor: c.page }]}>
              <Photo source={cover} fallbackIcon="floors" iconSize={32} />
            </View>
            <View style={styles.grow}>
              <Text style={[textStyles.rowTitle, { color: c.ink }]}>{project.name}</Text>
              <Text style={[textStyles.note, { color: c.ink }]}>
                {factsLine({ ...project, configurations: [], city: '' })}
              </Text>
            </View>
          </View>
          <View>
            <TextField
              label="Your question"
              value={message}
              onChangeText={enquiry.write}
              multiline
              multilineHeight={132}
              maxLength={ENQUIRY_MAX}
              hasError={problem !== ''}
            />
            <Text style={[textStyles.note, styles.count, { color: c.muted }]}>
              {enquiryCount(message)}
            </Text>
          </View>
          {problem ? (
            <Text
              style={[textStyles.bodySmall, { color: c.danger }]}
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
            >
              {problem}
            </Text>
          ) : null}
          <Text style={[textStyles.note, { color: c.ink }]}>
            Sending shares your name and phone number with {builder} so their team can call you
            back. It does not use a free reveal.
          </Text>
        </View>
      )}
    </Sheet>
  );
}

/** The project's photo in a house, then who has the question. With no photo, the plain done house. */
function Sent({
  project,
  cover,
  onClose,
}: {
  project: ProjectCard;
  cover: string | null;
  onClose: () => void;
}) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const title = `${project.builderName} has your message about ${project.name}`;
  const words = 'It went with your name and number. Their team will call you back.';
  useAnnounce(`${title}. ${words}`);
  const actions = (
    <>
      <Button label="Done" onPress={onClose} />
      <Button
        label="See more projects"
        variant="secondary"
        onPress={() => {
          onClose();
          router.dismissTo(
            { pathname: '/projects', params: projectListParams(project.city) },
            { withAnchor: true },
          );
        }}
      />
    </>
  );
  if (!cover) {
    return (
      <HousePanel tone="properties" icon="check" title={title} message={words}>
        {actions}
      </HousePanel>
    );
  }
  const height = width * HOUSE.height;
  const outline = width > 0 ? housePath(width, height, width * HOUSE.roof, 12) : '';
  return (
    <View style={styles.sent}>
      <View style={styles.house} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg
            width={width}
            height={height}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Defs>
              <ClipPath id="sent-house">
                <Path d={outline} />
              </ClipPath>
            </Defs>
            {/* The pale house stays if the photo does not load. */}
            <Path d={outline} fill={c.propertiesPale} />
            <SvgImage
              href={{ uri: cover }}
              width={width}
              height={height}
              preserveAspectRatio="xMidYMid slice"
              clipPath="url(#sent-house)"
            />
          </Svg>
        ) : null}
        <View style={[styles.tick, { backgroundColor: c.ink, borderColor: c.page }]}>
          <Icon name="check" size={32} color={c.onInk} />
        </View>
      </View>
      <Text
        style={[textStyles.heading, styles.centre, { color: c.ink }]}
        accessibilityRole="header"
      >
        {title}
      </Text>
      <Text style={[textStyles.body, styles.centre, { color: c.ink }]}>{words}</Text>
      <View style={styles.actions}>{actions}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 16 },
  about: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  grow: { flex: 1 },
  count: { marginTop: 8 },
  sent: { gap: 6 },
  // Room under the house for the half of the tick that hangs off it.
  house: { alignItems: 'center', marginBottom: 40 },
  tick: {
    position: 'absolute',
    bottom: -32,
    width: 64,
    height: 64,
    borderWidth: 4,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centre: { textAlign: 'center' },
  actions: { marginTop: 14, gap: 10 },
});
