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
import type { SubmitListingRequest } from '@buybuild/contracts/types';
import { submitListing } from '@/features/estate/estate.client';
import { ChoiceGroup } from '@/features/forms/ChoiceGroup';
import type { Choice } from '@/features/forms/ChoiceGroup';
import { parseRupeesToPaise } from '@buybuild/utils/formatters';

type Relationship = SubmitListingRequest['relationship'];
type Purpose = SubmitListingRequest['purpose'];
type PropertyType = SubmitListingRequest['propertyType'];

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

const PURPOSES: readonly Choice<Purpose>[] = [
  { id: 'sale', label: 'For sale' },
  { id: 'rent', label: 'For rent' },
];

const PROPERTY_TYPES: readonly Choice<PropertyType>[] = [
  { id: 'apartment', label: 'Apartment' },
  { id: 'villa', label: 'Villa or independent house' },
  { id: 'plot', label: 'Plot or land' },
  { id: 'commercial_office', label: 'Commercial office' },
  { id: 'commercial_shop', label: 'Shop or showroom' },
  { id: 'warehouse', label: 'Warehouse' },
  { id: 'industrial', label: 'Industrial' },
  { id: 'agricultural', label: 'Agricultural land' },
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
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [locality, setLocality] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');
  const [price, setPrice] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [error, setError] = useState('');
  const [isPosting, setIsPosting] = useState(false);

  const isRent = purpose === 'rent';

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
        ...(isRent ? { monthlyRentPaise: paise } : { salePricePaise: paise }),
        ...(referralCode.trim() === '' ? {} : { referralCode: referralCode.trim().toUpperCase() }),
      });

      router.replace(`/sell/posted?code=${listing.listingCode}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not post your listing.');
    } finally {
      setIsPosting(false);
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

      <Field label="Title" value={title} onChange={setTitle} placeholder="3 BHK in Vidyanagar" editable={!isPosting} />
      <Field
        label="Description"
        value={description}
        onChange={setDescription}
        placeholder="What a buyer should know. Optional."
        editable={!isPosting}
        multiline
      />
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
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Post listing</Text>
        )}
      </Pressable>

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
  page: { padding: 20, paddingBottom: 40, gap: 6, backgroundColor: '#f8fafc' },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
    marginTop: 14,
  },
  input: {
    backgroundColor: '#fff',
    borderColor: '#cbd5e1',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
    color: '#0f172a',
  },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  muted: { fontSize: 11, color: '#64748b', lineHeight: 17, marginTop: 8 },
  button: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  busy: { opacity: 0.7 },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  error: { backgroundColor: '#fff1f2', borderColor: '#fecdd3', borderWidth: 1, borderRadius: 12, padding: 14 },
  errorText: { color: '#9f1239', fontWeight: '700', fontSize: 13 },
});
