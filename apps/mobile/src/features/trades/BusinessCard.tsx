import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { OwnProvider } from '@buybuild/contracts/types';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { CutOut } from '@/features/ui/CutOut';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { Photo } from '@/features/ui/Photo';
import { TextLink } from '@/features/ui/TextLink';
import { radius, scale, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import {
  BUSINESS_ACTION_LABEL,
  BUSINESS_PAGE_LABEL,
  businessActions,
  businessPageLabel,
  businessStatus,
  canEditBusiness,
  canOpenProfile,
} from './myBusinesses';
import { tradeLabel } from './providerDisplay';
import { tradeCrop, tradeCut, tradeIcon, tradePicture } from './tradePhotos';
import { useBusinessMenu } from './useBusinessMenu';

const BADGE = { published: undefined, paused: 'danger' } as const;

/**
 * One of the owner's businesses, with its true status and what the API allows
 * from there. The first is drawn large. Only a live one opens its public page.
 */
export function BusinessCard({ business, isFirst }: { business: OwnProvider; isFirst: boolean }) {
  const c = useColors();
  const menu = useBusinessMenu(business);
  const status = businessStatus(business);
  const canOpen = canOpenProfile(business.status);
  const open = () => router.push(`/services/${business.listingCode}`);
  const tone =
    business.status === 'published' || business.status === 'paused'
      ? BADGE[business.status]
      : 'neutral';
  const badge = <Badge label={status.label} tone={tone} />;
  // Sending it back is a button above; the rest are rows.
  const pages = menu.pages.filter((page) => page !== 'review');
  const summary = `${business.businessName}, ${tradeLabel(business.category)}, ${status.label}`;

  return (
    <View
      style={[
        styles.card,
        isFirst ? styles.first : styles.other,
        { backgroundColor: c.page, borderColor: c.line },
      ]}
    >
      <Pressable
        onPress={open}
        disabled={!canOpen}
        accessibilityRole={canOpen ? 'button' : undefined}
        accessibilityLabel={summary}
        accessibilityHint={canOpen ? 'Opens the page customers see' : undefined}
        style={({ pressed }) => [!isFirst && styles.row, pressed && styles.pressed]}
      >
        {isFirst ? (
          <TopPicture business={business} badge={badge} />
        ) : (
          <SidePicture business={business} />
        )}
        <View style={isFirst ? styles.firstWords : styles.otherWords}>
          {isFirst ? null : badge}
          <Text style={[isFirst ? textStyles.titleSmall : textStyles.heading, { color: c.ink }]}>
            {business.businessName}
          </Text>
          <Text style={[textStyles.bodySmall, { color: c.ink }]}>
            {tradeLabel(business.category)}
          </Text>
        </View>
      </Pressable>

      <View style={isFirst ? styles.firstFoot : styles.otherFoot}>
        <Text style={[textStyles.bodySmall, { color: isFirst ? c.muted : c.ink }]} selectable>
          {status.note}
        </Text>
        {business.status === 'paused' ? (
          <Button
            label={BUSINESS_PAGE_LABEL.review}
            accessibilityLabel={`${BUSINESS_PAGE_LABEL.review} ${business.businessName}`}
            variant="secondary"
            onPress={() => menu.open('review')}
          />
        ) : null}
        {businessActions(business.status).length > 0 ? (
          <View style={styles.buttons}>
            {businessActions(business.status).map((action) => (
              <View key={action} style={styles.button}>
                <Button
                  label={BUSINESS_ACTION_LABEL[action]}
                  accessibilityLabel={`${BUSINESS_ACTION_LABEL[action]} ${business.businessName}`}
                  variant={action === 'unlist' ? 'quiet' : 'secondary'}
                  disabled={menu.isBusy}
                  onPress={() => menu.run(action)}
                />
              </View>
            ))}
          </View>
        ) : null}
        {pages.length > 0 ? (
          <View>
            {pages.map((page) => (
              <View key={page} style={[styles.page, { borderColor: c.line }]}>
                <DisclosureRow
                  title={businessPageLabel(page, business.isVerified)}
                  value={page === 'verification' && business.isVerified ? 'Verified' : undefined}
                  accessibilityLabel={`${businessPageLabel(page, business.isVerified)}, ${business.businessName}`}
                  onPress={() => menu.open(page)}
                />
              </View>
            ))}
          </View>
        ) : null}
        {canEditBusiness(business.status) ? (
          <TextLink
            label="Edit details"
            accessibilityLabel={`Edit details of ${business.businessName}`}
            variant="quiet"
            onPress={() =>
              router.push({ pathname: '/sell/service', params: { code: business.listingCode } })
            }
          />
        ) : null}
      </View>
      {menu.sheet}
    </View>
  );
}

function TopPicture({ business, badge }: { business: OwnProvider; badge: ReactNode }) {
  const c = useColors();
  const cut = tradeCut(business.category);
  return (
    <View style={[styles.top, { backgroundColor: c.servicesPale }]}>
      {cut ? (
        <View style={styles.cut}>
          <CutOut name={cut} height={292 * scale} />
        </View>
      ) : (
        <Photo
          source={tradePicture(business.category)}
          crop={tradeCrop(tradePicture(business.category))}
          fallbackIcon={tradeIcon(business.category)}
          iconSize={56}
          emptyColor={c.servicesPale}
        />
      )}
      <View style={styles.badge}>{badge}</View>
    </View>
  );
}

function SidePicture({ business }: { business: OwnProvider }) {
  const c = useColors();
  return (
    <View style={styles.side}>
      <Photo
        source={tradePicture(business.category)}
        crop={tradeCrop(tradePicture(business.category), 'own')}
        fallbackIcon={tradeIcon(business.category)}
        iconSize={36}
        emptyColor={c.servicesPale}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderCurve: 'continuous' },
  first: { overflow: 'hidden', boxShadow: shadows.card },
  other: { padding: 14, borderWidth: 1 },
  top: { height: 210 * scale, overflow: 'hidden' },
  // Stands on the words below; the picture area cuts off the rest.
  cut: { position: 'absolute', right: 40 * scale, top: 14 * scale },
  badge: { position: 'absolute', top: 14, left: 14 },
  row: { flexDirection: 'row', gap: 14 },
  side: {
    width: 104 * scale,
    height: 112 * scale,
    borderRadius: radius.segment,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  firstWords: { paddingTop: 16, paddingHorizontal: 16, gap: 2 },
  otherWords: { flex: 1, justifyContent: 'center', gap: 4 },
  firstFoot: { paddingHorizontal: 16, paddingBottom: 16, paddingTop: 4, gap: 14 },
  otherFoot: { marginTop: 14, gap: 14 },
  buttons: { flexDirection: 'row', gap: 8 },
  page: { borderTopWidth: 1 },
  button: { flex: 1 },
  pressed: { opacity: 0.75 },
});
