import { useState, type ReactNode } from 'react';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import type { SubmitListingRequest } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { Icon } from '@/features/ui/Icon';
import { Segmented } from '@/features/ui/Segmented';
import { TextField } from '@/features/ui/TextField';
import { useColors } from '@/lib/useColors';
import { minTouch, textStyles } from '@/lib/theme';
import { submitListing, uploadListingPhoto } from './estate.client';
import { FurnishingItemsPicker } from './FurnishingItemsPicker';
import type { PickedPhoto } from './listingPhotos';
import { PhotoPicker } from './PhotoPicker';
import { EMPTY_DRAFT, POST_STEPS, isHome, stepProblem, suggestedTitle, toRequest, type PostDraft } from './postDraft';

type FurnishingItems = NonNullable<SubmitListingRequest['furnishingItems']>;

const RELATIONSHIPS: readonly { id: SubmitListingRequest['relationship']; label: string }[] = [
  { id: 'owner', label: 'The owner' },
  { id: 'authorized_agent', label: 'An authorised agent' },
  { id: 'exclusive_agent', label: 'The exclusive agent' },
  { id: 'developer_rep', label: "The developer's representative" },
];
const TYPES: readonly { id: PostDraft['propertyType']; label: string }[] = [
  { id: 'apartment', label: 'Flat' },
  { id: 'villa', label: 'House or villa' },
  { id: 'builder_floor', label: 'Builder floor' },
  { id: 'plot', label: 'Plot' },
  { id: 'pg', label: 'PG' },
  { id: 'commercial_office', label: 'Office' },
  { id: 'commercial_shop', label: 'Shop' },
  { id: 'warehouse', label: 'Warehouse' },
];
const FURNISHING = [
  { id: 'unfurnished', label: 'Unfurnished' },
  { id: 'semi_furnished', label: 'Semi' },
  { id: 'fully_furnished', label: 'Fully' },
] as const;
const AMENITIES = ['Lift', 'Covered parking', 'Power backup', '24-hour security', 'Borewell water', 'Gym', 'Garden'];
const TENANTS: readonly { id: PostDraft['tenants'][number]; label: string }[] = [
  { id: 'family', label: 'Families' },
  { id: 'bachelor_men', label: 'Bachelor men' },
  { id: 'bachelor_women', label: 'Bachelor women' },
  { id: 'company', label: 'Company lease' },
];
const toggled = <T,>(list: readonly T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
const LAST_STEP = POST_STEPS.length - 1;

/**
 * Post a property (screen 8): a full-screen modal in five steps, the same
 * steps, titles and leads as the website's post page, one main button pinned
 * at the bottom. Every field is one `POST /v1/listings` accepts.
 *
 * Live on submit, reviewed afterwards; photos go up one at a time once the
 * listing exists, and a failed photo doesn't undo the listing.
 */
export function PostWizard() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [items, setItems] = useState<FurnishingItems>({});
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState('');
  const [isPosting, setPosting] = useState(false);
  const set = <K extends keyof PostDraft>(key: K, value: PostDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const home = isHome(draft.propertyType);
  const isRent = draft.purpose === 'rent';
  const isBlocked = step === 0 && draft.relationship === '';

  const next = async () => {
    const problem = stepProblem(step, draft);
    if (problem) return setError(problem);
    setError('');
    // The title is suggested once the details it comes from exist.
    if (step === 2 && draft.title === '') set('title', suggestedTitle(draft));
    if (step < LAST_STEP) return setStep(step + 1);

    setPosting(true);
    try {
      const furnished = home && (draft.furnishing === 'semi_furnished' || draft.furnishing === 'fully_furnished');
      const listing = await submitListing({
        ...toRequest(draft),
        ...(furnished && Object.keys(items).length > 0 ? { furnishingItems: items } : {}),
      });
      let missing = 0;
      for (const [index, photo] of photos.entries()) {
        setProgress(`Uploading photo ${index + 1} of ${photos.length}…`);
        try {
          await uploadListingPhoto(listing.id, photo);
        } catch {
          missing += 1;
        }
      }
      router.replace(`/sell/posted?code=${listing.listingCode}${missing ? `&missing=${missing}` : ''}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not post your listing.');
    } finally {
      setPosting(false);
      setProgress('');
    }
  };

  return (
    <KeyboardAvoidingView behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined} style={[styles.screen, { backgroundColor: c.page }]}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
        <View style={styles.progress} accessible accessibilityRole="progressbar" accessibilityLabel={`Step ${step + 1} of ${POST_STEPS.length}`}>
          <Text style={[textStyles.footnote, { color: c.muted }]}>
            {step + 1} of {POST_STEPS.length}
          </Text>
          <View style={styles.bars}>
            {POST_STEPS.map((_, i) => (
              <View key={i} style={[styles.bar, { backgroundColor: i <= step ? c.action : c.border }]} />
            ))}
          </View>
        </View>
        <View style={styles.heading}>
          <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
            {POST_STEPS[step]?.title}
          </Text>
          <Text style={[textStyles.subheadline, { color: c.muted }]}>{POST_STEPS[step]?.lead}</Text>
        </View>

        {step === 0 ? (
          <>
            <Group label="I want to">
              <Segmented
                options={[{ id: 'rent', label: 'Rent it out' }, { id: 'sale', label: 'Sell it' }]}
                selected={draft.purpose}
                onSelect={(purpose) => set('purpose', purpose)}
                accessibilityLabel="I want to"
              />
            </Group>
            <Group label="Property type">
              <View style={styles.wrap}>
                {TYPES.map((type) => (
                  <Chip key={type.id} label={type.label} isSelected={draft.propertyType === type.id} onPress={() => set('propertyType', type.id)} />
                ))}
              </View>
            </Group>
            <Group label="I am" note="Required. Only the owner, or someone they authorise, may list a property.">
              <View accessibilityRole="radiogroup">
                {RELATIONSHIPS.map((option) => {
                  const isOn = draft.relationship === option.id;
                  return (
                    <Pressable
                      key={option.id}
                      onPress={() => set('relationship', option.id)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: isOn }}
                      style={[styles.row, { borderBottomColor: c.border }]}
                    >
                      <Text style={[textStyles.body, styles.grow, { color: c.ink }]}>{option.label}</Text>
                      {isOn ? <Icon name="check" size={20} color={c.actionText} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            </Group>
          </>
        ) : null}

        {step === 1 ? (
          <>
            <TextField label="City" value={draft.city} onChangeText={(v) => set('city', v)} placeholder="Dharwad" textContentType="addressCity" />
            <TextField label="Locality" value={draft.locality} onChangeText={(v) => set('locality', v)} placeholder="Vidyanagar" />
            <TextField label="State" value={draft.state} onChangeText={(v) => set('state', v)} placeholder="Karnataka" textContentType="addressState" />
            <TextField
              label="Pincode"
              value={draft.pincode}
              onChangeText={(v) => set('pincode', v.replace(/\D/g, '').slice(0, 6))}
              placeholder="580020"
              keyboardType="number-pad"
              maxLength={6}
              hint="Optional. Buyers see the area, never the exact address."
            />
          </>
        ) : null}

        {step === 2 ? (
          <>
            {home ? (
              <>
                <Group label="Bedrooms">
                  <View style={styles.wrap}>
                    {[1, 2, 3, 4].map((n) => (
                      <Chip key={n} label={n === 4 ? '4+' : String(n)} isSelected={draft.bedrooms === n} onPress={() => set('bedrooms', draft.bedrooms === n ? null : n)} />
                    ))}
                  </View>
                </Group>
                <Group label="Bathrooms">
                  <View style={styles.wrap}>
                    {[1, 2, 3].map((n) => (
                      <Chip key={n} label={n === 3 ? '3+' : String(n)} isSelected={draft.bathrooms === n} onPress={() => set('bathrooms', draft.bathrooms === n ? null : n)} />
                    ))}
                  </View>
                </Group>
                <Group label="Furnishing">
                  <Segmented options={FURNISHING} selected={draft.furnishing || 'unfurnished'} onSelect={(v) => set('furnishing', v)} accessibilityLabel="Furnishing" />
                </Group>
                {draft.furnishing === 'semi_furnished' || draft.furnishing === 'fully_furnished' ? (
                  <FurnishingItemsPicker items={items} onChange={setItems} disabled={isPosting} />
                ) : null}
              </>
            ) : null}
            <TextField label="Built-up area" value={draft.area} onChangeText={(v) => set('area', v.replace(/\D/g, ''))} keyboardType="number-pad" suffix="sq ft" hint="Optional." />
            <TextField
              label={isRent ? 'Rent' : 'Price'}
              value={draft.price}
              onChangeText={(v) => set('price', v)}
              keyboardType="numbers-and-punctuation"
              prefix="₹"
              suffix={isRent ? '/month' : undefined}
              placeholder={isRent ? '18,000' : '45,00,000'}
            />
            {isRent ? (
              <TextField label="Deposit" value={draft.deposit} onChangeText={(v) => set('deposit', v)} keyboardType="numbers-and-punctuation" prefix="₹" hint="Optional." />
            ) : null}
          </>
        ) : null}

        {step === 3 ? (
          <>
            <PhotoPicker photos={photos} onChange={setPhotos} disabled={isPosting} />
            <TextField label="Title" value={draft.title} onChangeText={(v) => set('title', v)} hint="Suggested from your details. Change it if you like." />
            <TextField label="Description" value={draft.description} onChangeText={(v) => set('description', v)} multiline placeholder="What a buyer should know. Optional." />
          </>
        ) : null}

        {step === 4 ? (
          <>
            <Group label="Amenities">
              <View style={styles.wrap}>
                {AMENITIES.map((amenity) => (
                  <Chip key={amenity} label={amenity} isSelected={draft.amenities.includes(amenity)} onPress={() => set('amenities', toggled(draft.amenities, amenity))} />
                ))}
              </View>
            </Group>
            {isRent ? (
              <>
                <Group label="Who can rent" note="None selected means anyone.">
                  <View style={styles.wrap}>
                    {TENANTS.map((tenant) => (
                      <Chip key={tenant.id} label={tenant.label} isSelected={draft.tenants.includes(tenant.id)} onPress={() => set('tenants', toggled(draft.tenants, tenant.id))} />
                    ))}
                  </View>
                </Group>
                <SwitchRow label="Non-veg allowed" value={draft.isNonVegAllowed} onChange={(v) => set('isNonVegAllowed', v)} />
                <SwitchRow label="Pets allowed" value={draft.isPetsAllowed} onChange={(v) => set('isPetsAllowed', v)} />
              </>
            ) : null}
            {/* Paid on review, not on posting: posting is something anyone can do at will. */}
            <TextField
              label="Agent code"
              value={draft.referralCode}
              onChangeText={(v) => set('referralCode', v)}
              autoCapitalize="characters"
              hint="Optional. If an agent brought you here, their code earns them a commission once the listing passes review."
            />
            <Text style={[textStyles.footnote, { color: c.muted }]}>
              Free to post. It goes live straight away; we review every listing and tell you if anything needs changing.
            </Text>
          </>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: c.border, backgroundColor: c.page, paddingBottom: Math.max(insets.bottom, 16) }]}>
        {error ? (
          <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        {progress ? (
          <Text style={[textStyles.footnote, { color: c.muted }]} accessibilityLiveRegion="polite">
            {progress}
          </Text>
        ) : null}
        <View style={styles.buttons}>
          {step > 0 ? (
            <View style={styles.grow}>
              <Button label="Back" variant="secondary" onPress={() => setStep(step - 1)} disabled={isPosting} />
            </View>
          ) : null}
          <View style={styles.main}>
            <Button
              label={step === LAST_STEP ? 'Post property' : 'Continue'}
              onPress={() => void next()}
              isLoading={isPosting}
              disabled={isBlocked}
              accessibilityHint={isBlocked ? 'Choose who you are first' : undefined}
            />
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function Group({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={styles.group}>
      <Text style={[textStyles.headline, { color: c.ink }]}>{label}</Text>
      {children}
      {note ? <Text style={[textStyles.footnote, { color: c.muted }]}>{note}</Text> : null}
    </View>
  );
}

function SwitchRow({ label, value, onChange }: { label: string; value: boolean; onChange: (next: boolean) => void }) {
  const c = useColors();
  return (
    <View style={[styles.row, { borderBottomColor: c.border }]}>
      <Text style={[textStyles.body, styles.grow, { color: c.ink }]}>{label}</Text>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} trackColor={{ true: c.action, false: c.border }} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { padding: 16, gap: 20, paddingBottom: 32 },
  progress: { gap: 6 },
  bars: { flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  heading: { gap: 4 },
  group: { gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { minHeight: minTouch + 4, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  grow: { flex: 1 },
  main: { flex: 2 },
  footer: { paddingHorizontal: 16, paddingTop: 12, gap: 8, borderTopWidth: StyleSheet.hairlineWidth },
  buttons: { flexDirection: 'row', gap: 10 },
});
