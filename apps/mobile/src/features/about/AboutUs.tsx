import { Alert, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { IconRow } from '@/features/account/IconRow';
import { OPENS_IN_BROWSER, openSitePage } from '@/features/account/legalLinks';
import { RowCard } from '@/features/account/RowCard';
import { usePremium } from '@/features/premium/useMembership';
import { Button } from '@/features/ui/Button';
import { FactRows } from '@/features/ui/FactRows';
import { Icon, type IconName } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { PLAY_STORE_URL } from '@/features/update/UpdateRequired';
import { Logo } from '@/features/welcome/Logo';
import { APP_VERSION, IOS_APP_STORE_ID } from '@/lib/config';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { storeLink } from '@/lib/updateRequired';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { CONTACT_FACTS, SUPPORT_EMAIL } from './companyFacts';

const POLICIES: { icon: IconName; title: string; detail: string; path: string }[] = [
  { icon: 'document', title: 'Terms of use', detail: 'The rules we both follow', path: '/terms' },
  { icon: 'lock', title: 'Privacy policy', detail: 'What we keep and why', path: '/privacy' },
  {
    icon: 'trash',
    title: 'If you delete your account',
    detail: 'What goes and what stays',
    path: '/delete-account',
  },
];

interface Principle {
  icon: IconName;
  title: string;
  words: string;
}

/** Every word here is on the website's About page. */
const PRINCIPLES: Principle[] = [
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

/** Who runs Buy N Build, its policies, and how to reach the company. */
export function AboutUs() {
  const c = useColors();
  const bottomInset = useBottomInset();
  const { isScrolled, scrolling } = useScrolled();
  const free = usePremium().data?.freeMonthlyReveals;
  const store = storeLink(process.env.EXPO_OS, IOS_APP_STORE_ID, PLAY_STORE_URL);
  const how: Principle[] = [
    {
      icon: 'shield',
      title: 'Verified by Buy N Build',
      words:
        'The owner proved who they are with DigiLocker. It is not proof that they own the home. Agents, shops and workers do not get this mark.',
    },
    ...(free
      ? [
          {
            icon: 'rupee' as const,
            title: `${free} owner numbers free, every month`,
            words: 'You call the owner yourself.',
          },
        ]
      : []),
    ...PRINCIPLES,
  ];

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <ScrollView
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 32 + bottomInset }}
      >
        <ScreenHeader leading="back" title="About and policies" />
        <View style={styles.sides}>
          <OverlapCard padding={20}>
            <View style={styles.who}>
              <Logo width={90} color={c.ink} />
              <Text style={[textStyles.heading, styles.centre, { color: c.ink }]}>
                Homes, materials and people to build
              </Text>
              <Text style={[textStyles.body, styles.centre, { color: c.muted }]}>
                Made for Hubli, Dharwad and the towns around.
              </Text>
            </View>
          </OverlapCard>

          <View style={styles.section}>
            <SectionTitle title="Policies" />
            <RowCard>
              {POLICIES.map(({ path, ...row }) => (
                <IconRow
                  key={path}
                  {...row}
                  role="link"
                  accessibilityHint={OPENS_IN_BROWSER}
                  onPress={() => openSitePage(path)}
                />
              ))}
            </RowCard>
            <Text style={[textStyles.note, { color: c.muted }]}>These open on our website.</Text>
          </View>

          <View style={styles.section}>
            <SectionTitle title="How we work" />
            <View style={[styles.card, { backgroundColor: c.page }]}>
              {how.map(({ icon, title, words }, index) => (
                <View
                  key={title}
                  accessible
                  style={[styles.principle, index > 0 && [styles.line, { borderTopColor: c.line }]]}
                >
                  <Icon name={icon} color={icon === 'shield' ? c.good : c.ink} />
                  <View style={styles.fill}>
                    <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
                    <Text style={[textStyles.body, { color: c.muted }]}>{words}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <SectionTitle title="Contact us" />
            <View style={[styles.card, styles.contact, { backgroundColor: c.page }]}>
              <View>
                <Text style={[textStyles.rowTitle, { color: c.ink }]} selectable>
                  {SUPPORT_EMAIL}
                </Text>
                <Text style={[textStyles.note, { color: c.muted }]}>We reply by email.</Text>
              </View>
              <Button label="Email us" icon="mail" variant="soft" onPress={email} />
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

          {APP_VERSION || store ? (
            <View style={styles.section}>
              <SectionTitle title="This app" />
              <View style={[styles.card, { backgroundColor: c.page }]}>
                {APP_VERSION ? (
                  <FactRows facts={[{ label: 'Version', value: APP_VERSION }]} />
                ) : null}
                {store ? (
                  <TextLink
                    label="Rate the app"
                    role="link"
                    accessibilityHint={store.label}
                    onPress={() => void Linking.openURL(store.url).catch(() => undefined)}
                    isAtEnd
                  />
                ) : null}
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  fill: { flex: 1, minWidth: 0, gap: 2 },
  sides: { paddingHorizontal: pageEdge },
  who: { alignItems: 'center', gap: 6 },
  centre: { textAlign: 'center' },
  section: { marginTop: 20, gap: 10 },
  card: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  principle: { flexDirection: 'row', gap: 12, paddingVertical: 14 },
  line: { borderTopWidth: 1 },
  contact: { paddingVertical: 14, gap: 14 },
});
