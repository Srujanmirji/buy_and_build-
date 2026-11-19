import { useState } from 'react';
import { Stack, router } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { FurnishingItems, SubmitListingRequest } from '@buybuild/contracts/types';
import { submitListing, uploadListingPhoto } from '@/features/estate/estate.client';
import type { PickedPhoto } from '@/features/estate/listingPhotos';
import { PhotoPicker } from '@/features/estate/PhotoPicker';
import { FurnishingItemsPicker } from '@/features/estate/FurnishingItemsPicker';
import { PROPERTY_TYPES } from '@/features/estate/listingDisplay';
import { ChoiceGroup } from '@/features/forms/ChoiceGroup';
import type { Choice } from '@/features/forms/ChoiceGroup';
import { parseRupeesToPaise } from '@buybuild/utils/formatters';
import { colors, fonts, radius } from '@/lib/theme';

type Relationship = SubmitListingRequest['relationship'];
type Purpose = SubmitListingRequest['purpose'];
type PropertyType = SubmitListingRequest['propertyType'];
type Furnishing = NonNullable<SubmitListingRequest['furnishing']>;

/**
 * Who is entitled to sell this, in their own words.
 *
 * Required and deliberately not defaulted on the server either — who may sell
 * a property is a legal question, not a form convenience — so this screen does
 * not pre-select one.
 */
const RELATIONSHIPS: readonly Choice<Relationship>[] = [
  { id: 'owner', label: 'I own it' },
  { id: 'authorized_agent', label: 'I am an authorised agent' },
  { id: 'exclusive_agent', label: 'I have an exclusive mandate' },
  { id: 'developer_rep', label: 'I represent the developer' },
];

const FURNISHINGS: readonly Choice<Furnishing>[] = [
  { id: 'unfurnished', label: 'Unfurnished' },
  { id: 'semi_furnished', label: 'Semi-furnished', hint: 'Some fittings, like fans, lights or wardrobes' },
  { id: 'fully_furnished', label: 'Fully furnished', hint: 'Ready to live in, with furniture and appliances' },
];

/** Furnishing means something for a home; for a plot or a warehouse it does not. */
const FURNISHABLE: readonly PropertyType[] = ['apartment', 'villa'];

const PURPOSES: readonly Choice<Purpose>[] = [
  { id: 'sale', label: 'For sale' },
  { id: 'rent', label: 'For rent' },
];

/**
 * Posts a property to the marketplace.
 *
 * The same endpoint the website posts to, with the same consequence: it is
 * live the moment it is accepted, and reviewed afterwards. The screen says so
 * rather than implying a queue that does not exist.
 *
 * No photographs — the listing schema has no image fields at all, on either
 * surface. There is no object storage anywhere in the project yet.
 */
export default function PostProperty() {
  const [relationship, setRelationship] = useState<Relationship | ''>('');
  const [purpose, setPurpose] = useState<Purpose>('sale');
  const [propertyType, setPropertyType] = useState<PropertyType>('apartment');
  const [furnishing, setFurnishing] = useState<Furnishing | ''>('');
  const [furnishingItems, setFurnishingItems] = useState<FurnishingItems>({});
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [locality, setLocality] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');
  const [price, setPrice] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [isPosting, setIsPosting] = useState(false);

  const isRent = purpose === 'rent';
  const isFurnishable = FURNISHABLE.includes(propertyType);
  // Items only for a furnished home: an unfurnished one with a fridge is a contradiction.
  const hasItems = isFurnishable && furnishing !== '' && furnishing !== 'unfurnished';

  const submit = async () => {
    if (relationship === '') return setError('Say how you are entitled to list this property.');
    if (title.trim().length < 6) return setError('Give the listing a title people will recognise.');
    if (locality.trim() === '') return setError('Enter the locality.');
    if (city.trim() === '') return setError('Enter the city.');
    if (state.trim() === '') return setError('Enter the state.');
    if (pincode !== '' && !/^[1-9][0-9]{5}$/.test(pincode)) {
      return setError('A pincode is six digits, or leave it empty.');
    }

    // A sale needs a price and a rental needs a rent — the server refuses
    // either way round, and the database refuses under that.
    const paise = parseRupeesToPaise(price);
    if (paise === null) {
      return setError(isRent ? 'Enter the monthly rent in rupees.' : 'Enter the price in rupees.');
    }

    setIsPosting(true);
    setError('');

    try {
      const listing = await submitListing({
        relationship,
        purpose,
        propertyType,
        title: title.trim(),
        // Left off entirely rather than sent empty: absent and blank are
        // different answers, and the schema treats them differently.
        ...(description.trim() === '' ? {} : { description: description.trim() }),
        localityPublic: locality.trim(),
        city: city.trim(),
        state: state.trim(),
        ...(pincode === '' ? {} : { pincode }),
        // Left off when not said, or when the type has no furnishing to speak of.
        ...(isFurnishable && furnishing !== '' ? { furnishing } : {}),
        ...(hasItems && Object.keys(furnishingItems).length > 0 ? { furnishingItems } : {}),
        ...(isRent ? { monthlyRentPaise: paise } : { salePricePaise: paise }),
        ...(referralCode.trim() === '' ? {} : { referralCode: referralCode.trim().toUpperCase() }),
      });

      // The listing exists now; photos go up one at a time, as the API takes them.
      // A failed photo does not undo the listing: the posted screen says how many are missing.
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
      setIsPosting(false);
      setProgress('');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ headerShown: true, title: 'Post a property' }} />

      {error !== '' && (
        <View style={styles.error} accessibilityRole="alert">
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      <ChoiceGroup
        label="Your relationship to the property"
        choices={RELATIONSHIPS}
        value={relationship}
        onChange={setRelationship}
        disabled={isPosting}
      />

      <ChoiceGroup
        label="Listing for"
        choices={PURPOSES}
        value={purpose}
        onChange={setPurpose}
        disabled={isPosting}
      />

      <ChoiceGroup
        label="Property type"
        choices={PROPERTY_TYPES}
        value={propertyType}
        onChange={setPropertyType}
        disabled={isPosting}
      />

      {isFurnishable ? (
        <ChoiceGroup
          label="Furnishing (optional)"
          choices={FURNISHINGS}
          value={furnishing}
          onChange={setFurnishing}
          disabled={isPosting}
        />
      ) : null}
      {hasItems ? (
        <FurnishingItemsPicker items={furnishingItems} onChange={setFurnishingItems} disabled={isPosting} />
      ) : null}

      <Field label="Title" value={title} onChange={setTitle} placeholder="3 BHK in Vidyanagar" editable={!isPosting} />
      <Field
        label="Description"
        value={description}
        onChange={setDescription}
        placeholder="What a buyer should know. Optional."
        editable={!isPosting}
        multiline
      />
      <PhotoPicker photos={photos} onChange={setPhotos} disabled={isPosting} />
      <Field label="Locality" value={locality} onChange={setLocality} placeholder="Vidyanagar" editable={!isPosting} />
      <Field label="City" value={city} onChange={setCity} placeholder="Hubballi" editable={!isPosting} />
      <Field label="State" value={state} onChange={setState} placeholder="Karnataka" editable={!isPosting} />

      <Text style={styles.label}>Pincode (optional)</Text>
      <TextInput
        style={styles.input}
        value={pincode}
        onChangeText={(text) => setPincode(text.replace(/\D/g, '').slice(0, 6))}
        placeholder="580020"
        keyboardType="number-pad"
        maxLength={6}
        editable={!isPosting}
      />

      <Text style={styles.label}>{isRent ? 'Monthly rent (₹)' : 'Price (₹)'}</Text>
      <TextInput
        style={styles.input}
        value={price}
        onChangeText={setPrice}
        placeholder={isRent ? '18,000' : '45,00,000'}
        keyboardType="numbers-and-punctuation"
        editable={!isPosting}
      />

      <Field
        label="Agent code (optional)"
        value={referralCode}
        onChange={setReferralCode}
        placeholder="BNBLIVE1"
        editable={!isPosting}
        autoCapitalize="characters"
      />
      {/* Paid on review, not on posting — posting is something anyone can do at will. */}
      <Text style={styles.muted}>
        If an agent brought you here, their code earns them a commission once the listing passes
        review.
      </Text>

      <Pressable
        style={[styles.button, isPosting && styles.busy]}
        onPress={() => void submit()}
        disabled={isPosting}
        accessibilityRole="button"
      >
        {isPosting ? (
          <ActivityIndicator color={colors.onAction} />
        ) : (
          <Text style={styles.buttonText}>Post listing</Text>
        )}
      </Pressable>
      {progress ? (
        <Text style={styles.muted} accessibilityLiveRegion="polite">
          {progress}
        </Text>
      ) : null}

      <Text style={styles.muted}>
        Your listing goes live straight away and is checked afterwards. If it is taken down you
        will be told why.
      </Text>
    </ScrollView>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  editable,
  multiline = false,
  autoCapitalize = 'sentences',
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  editable: boolean;
  multiline?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'characters';
}) {
  return (
    <>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && styles.multiline]}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        editable={editable}
        multiline={multiline}
        autoCapitalize={autoCapitalize}
      />
    </>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40, gap: 6, backgroundColor: colors.page },
  label: {
    fontSize: 11,
    fontFamily: fonts.bold,
    color: colors.muted,
    textTransform: 'uppercase',
    marginTop: 14,
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.control,
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16, fontFamily: fonts.regular,
    color: colors.ink,
  },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  muted: { fontSize: 11, fontFamily: fonts.regular, color: colors.muted, lineHeight: 17, marginTop: 8 },
  button: {
    backgroundColor: colors.action,
    borderRadius: radius.control,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  busy: { opacity: 0.7 },
  buttonText: { color: colors.onAction, fontFamily: fonts.bold, fontSize: 14 },
  error: { backgroundColor: colors.errorPale, borderColor: colors.errorLine, borderWidth: 1, borderRadius: radius.card, padding: 14 },
  errorText: { color: colors.error, fontFamily: fonts.bold, fontSize: 13 },
});
