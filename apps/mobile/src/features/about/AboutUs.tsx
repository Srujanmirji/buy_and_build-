import { router, type Href } from 'expo-router';
import {
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { LEGAL_PAGES, OPENS_IN_BROWSER, openSitePage } from '@/features/account/legalLinks';
import { CardLine, RowCard } from '@/features/account/RowCard';
import { Button } from '@/features/ui/Button';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { Icon, type IconName } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { PICTURES } from '@/features/ui/pictures';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { toneColors, type SectionTone } from '@/features/ui/tone';
import { minTouch, pageEdge, radius, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { CONTACT_FACTS, SUPPORT_EMAIL } from './companyFacts';

/** How far the first card stands up over the header. */
const LIFT = 30;

/** Every word here is on the website's About or Contact page. */
interface Pillar {
  title: string;
  words: string;
  link: string;
  href: Href;
  tone: SectionTone;
  picture: number | null;
}

const PROPERTY: Pillar = {
  title: 'Property',
  words:
    'Homes, plots and commercial space listed by owners, agents and developers. Phone numbers stay hidden until someone asks to see one.',
  link: 'Browse properties',
  href: '/',
  tone: 'properties',
  picture: PICTURES.villaBanner,
};

const OTHERS: Pillar[] = [
  {
    title: 'Materials',
    words: 'Cement, steel, bricks and finishing materials from sellers near you.',
    link: 'Browse materials',
    href: '/materials',
    tone: 'materials',
    picture: PICTURES.steelWork,
  },
  {
    title: 'Services',
    words: 'Architects, contractors, plumbers and electricians, by locality.',
    link: 'Find someone',
    href: '/services',
    tone: 'services',
    picture: PICTURES.plumbers,
  },
];

const PRINCIPLES: { icon: IconName; title: string; words: string }[] = [
  {
    icon: 'check',
    title: 'Checked by our team',
    words:
      'Agents’ and builders’ listings, and material sellers, are approved before they appear. Owners’ listings and business pages go live at once and we check them after.',
  },
  {
    icon: 'lock',
    title: 'Your number is not the product',
    words: 'We do not sell contact data, and every reveal is logged and visible in your account.',
  },
  { icon: 'tag', title: 'Honest pricing', words: 'Material prices include GST.' },
  {
    icon: 'document',
    title: 'Accountable listings',
    words:
      'Misleading or discriminatory listings are removed. We tell the owner why and what to fix.',
  },
];

const email = () =>
  void Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() =>
    Alert.alert('No email app found', `Write to ${SUPPORT_EMAIL}.`),
  );

/** Who runs Buy N Build and how to reach the company. */
export function AboutUs() {
  const c = useColors();
  const bottomInset = useBottomInset();
  const { isScrolled, scrolling } = useScrolled();

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <ScrollView
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 32 + bottomInset }}
      >
        <ScreenHeader
          tone="properties"
          leading="back"
          right={<Text style={[textStyles.label, styles.fill, { color: c.ink }]}>About us</Text>}
          title="Building a home in India involves too many strangers"
          overlap={LIFT}
        >
          <Image
            source={PICTURES.houseCut ?? undefined}
            style={styles.house}
            resizeMode="contain"
          />
        </ScreenHeader>
        <View style={styles.sides}>
          <OverlapCard lift={LIFT} padding={20}>
            <Text style={[textStyles.body, { color: c.ink }]}>
              So we put finding a property, buying the materials to build on it, and hiring the
              people to do the work in one place, with real people on the other side of every
              conversation.
            </Text>
          </OverlapCard>

          <View style={styles.section}>
            <Heading>Three marketplaces, one platform</Heading>
            <PillarCard {...PROPERTY} height={176} />
            <View style={styles.pair}>
              {OTHERS.map((pillar) => (
                <PillarCard key={pillar.title} {...pillar} height={124} />
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Heading>What we hold ourselves to</Heading>
            <RowCard>
              {PRINCIPLES.map((principle) => (
                <CardLine key={principle.title}>
                  <View style={styles.principle}>
                    <View style={[styles.plate, { backgroundColor: c.propertiesPale }]}>
                      <Icon name={principle.icon} size={20} color={c.ink} />
                    </View>
                    <View style={styles.fill}>
                      <Text
                        style={[textStyles.rowTitle, { color: c.ink }]}
                        accessibilityRole="header"
                      >
                        {principle.title}
                      </Text>
                      <Text style={[textStyles.bodySmall, { color: c.muted }]}>
                        {principle.words}
                      </Text>
                    </View>
                  </View>
                </CardLine>
              ))}
            </RowCard>
          </View>

          <View style={[styles.contact, { borderColor: c.line }]}>
            <View style={[styles.reach, { backgroundColor: c.propertiesPale }]}>
              <Heading>Contact us</Heading>
              <View>
                <Text style={[textStyles.heading, { color: c.ink }]} selectable>
                  {SUPPORT_EMAIL}
                </Text>
                <Text style={[textStyles.bodySmall, { color: c.ink }]}>We reply by email.</Text>
              </View>
              <Button label="Email us" icon="mail" onPress={email} />
            </View>
            <View style={styles.facts}>
              {CONTACT_FACTS.map(({ label, value }) => (
                <View key={label} accessible>
                  <Text style={[textStyles.note, { color: c.muted }]}>{label}</Text>
                  <Text style={[textStyles.label, { color: c.ink }]} selectable>
                    {value}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          <RowCard>
            {LEGAL_PAGES.map((page) => (
              <CardLine key={page.path}>
                <DisclosureRow
                  title={page.label}
                  role="link"
                  accessibilityHint={OPENS_IN_BROWSER}
                  onPress={() => openSitePage(page.path)}
                />
              </CardLine>
            ))}
          </RowCard>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="properties" />
    </View>
  );
}

function Heading({ children }: { children: string }) {
  const c = useColors();
  return (
    <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
      {children}
    </Text>
  );
}

function PillarCard({
  title,
  words,
  link,
  href,
  tone,
  picture,
  height,
}: Pillar & { height: number }) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  return (
    <View
      style={[
        styles.pillar,
        { flexBasis: 150 * fontScale, backgroundColor: toneColors(tone).pale },
      ]}
    >
      <Image
        source={picture ?? undefined}
        style={[styles.picture, { height }]}
        resizeMode="cover"
      />
      <View style={styles.pillarWords}>
        <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
          {title}
        </Text>
        <Text style={[textStyles.bodySmall, { color: c.ink }]}>{words}</Text>
        <Pressable
          onPress={() => router.dismissTo(href)}
          accessibilityRole="button"
          accessibilityLabel={link}
          style={({ pressed }) => [styles.browse, pressed && styles.pressed]}
        >
          <Text style={[textStyles.labelSmall, { color: c.ink }]}>{link}</Text>
          <Icon name="chevronRight" size={18} color={c.ink} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  fill: { flex: 1 },
  house: { width: '100%', height: 200, marginBottom: -24 },
  sides: { paddingHorizontal: pageEdge, gap: 36 },
  section: { gap: 12 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  pillar: {
    maxWidth: '100%',
    flexGrow: 1,
    overflow: 'hidden',
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  picture: { width: '100%' },
  pillarWords: { flexGrow: 1, padding: 14, paddingBottom: 6, gap: 4 },
  browse: {
    minHeight: minTouch,
    marginTop: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pressed: { opacity: 0.75 },
  principle: { flexDirection: 'row', gap: 14, paddingVertical: 16 },
  plate: {
    width: 42,
    height: 42,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contact: {
    overflow: 'hidden',
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  reach: { padding: 16, gap: 12 },
  facts: { padding: 16, gap: 14 },
});
