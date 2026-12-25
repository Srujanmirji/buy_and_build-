import { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { ClipPath, Defs, Image as SvgImage, Path } from 'react-native-svg';
import type { ProjectCard } from '@buybuild/contracts/types';
import { EnquirySheet, useEnquiry, type Enquiry } from '@/features/reveals/EnquirySheet';
import { Button } from '@/features/ui/Button';
import { housePath } from '@/features/ui/housePath';
import { HousePanel } from '@/features/ui/HousePanel';
import { Icon } from '@/features/ui/Icon';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { radius, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { factsLine } from './projectPage';
import { projectListParams } from './projectSearch';

/** The sent photo's house, as drawn: height and roof over its width. */
const HOUSE = { height: 224 / 372, roof: 80 / 372 };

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
      sent={<Sent project={project} cover={cover} onClose={enquiry.close} />}
    />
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
