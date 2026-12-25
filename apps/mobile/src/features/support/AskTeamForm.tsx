import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Sku } from '@buybuild/contracts/types';
import { useUnsavedChangesGuard } from '@/features/account/unsavedChanges';
import { Field } from '@/features/estate/post/fields';
import { ProductPicture } from '@/features/marketplace/ProductHero';
import { Button } from '@/features/ui/Button';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { useFieldInView } from '@/features/ui/useFieldInView';
import { pageEdge, scale, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { useKeyboardCover } from '@/lib/useKeyboardInset';
import {
  MESSAGE_MAX,
  NAME_MAX,
  questionErrors,
  type QuestionErrors,
  type TeamQuestion,
} from './askTeam';

/** How far the message card stands up over the header. */
const LIFT = 40;

interface AskTeamFormProps {
  product: Pick<Sku, 'category' | 'imageUrl'>;
  pincode: string | null;
  initial: TeamQuestion;
  isSending: boolean;
  /** The server's own words when it refused, or that it could not be reached. */
  failure: string;
  onSend: (question: TeamQuestion) => void;
}

/** A question to our team about a product. The rules are in askTeam.ts. */
export function AskTeamForm({
  product,
  pincode,
  initial,
  isSending,
  failure,
  onSend,
}: AskTeamFormProps) {
  const c = useColors();
  // Kept, because the page makes a new `initial` each time it draws.
  const [first] = useState(initial);
  const [question, setQuestion] = useState(first);
  const [errors, setErrors] = useState<QuestionErrors>({});
  const isDirty = (Object.keys(first) as (keyof TeamQuestion)[]).some(
    (key) => question[key] !== first[key],
  );
  useUnsavedChangesGuard({ isDirty, isSaving: isSending });
  // Android's footer rides its own keyboard; iPhone's needs the whole page lifted.
  const cover = useKeyboardCover();
  const lifted = process.env.EXPO_OS === 'ios' ? cover : 0;
  const fieldInView = useFieldInView(lifted > 0);
  const { isScrolled, scrolling } = useScrolled();

  const change = (key: keyof TeamQuestion) => (value: string) => {
    setQuestion((current) => ({ ...current, [key]: value }));
    // A field being fixed stops being flagged; a new problem waits for Send.
    setErrors((current) => ({ ...current, [key]: undefined }));
  };
  const send = () => {
    const found = questionErrors(question);
    setErrors(found);
    if (Object.keys(found).length === 0) onSend(question);
  };
  // The button stays on screen while the field it is about may not be, so the reason is said beside it too.
  const problem = errors.message ?? errors.name ?? errors.email ?? failure;
  useAnnounce(problem);

  return (
    <View style={[styles.screen, { backgroundColor: c.page, paddingBottom: lifted }]}>
      <ScrollView
        {...fieldInView}
        onScroll={(event) => {
          fieldInView.onScroll(event);
          scrolling.onScroll(event);
        }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={styles.page}
      >
        <ScreenHeader
          tone="materials"
          leading="back"
          title="Ask our team"
          subtitle={
            pincode === null
              ? 'Tell us what you need. We can help you find it.'
              : `No seller near ${pincode} has this yet. We can help you find it.`
          }
          overlap={LIFT}
          art={
            <View style={styles.picture}>
              <ProductPicture product={product} height={Math.round(200 * scale)} />
            </View>
          }
        />
        <View style={styles.sides}>
          <OverlapCard lift={LIFT} padding={18}>
            <Field
              label="What do you need?"
              value={question.message}
              onChangeText={change('message')}
              error={errors.message}
              multiline
              multilineHeight={110}
              maxLength={MESSAGE_MAX}
            />
          </OverlapCard>
          <Field
            label="Your name"
            value={question.name}
            onChangeText={change('name')}
            error={errors.name}
            maxLength={NAME_MAX}
            autoComplete="name"
            textContentType="name"
            autoCapitalize="words"
          />
          <Field
            label="Email"
            value={question.email}
            onChangeText={change('email')}
            error={errors.email}
            hint="We reply by email."
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Field
            label="Phone"
            isOptional
            value={question.phone}
            onChangeText={change('phone')}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            maxLength={20}
          />
        </View>
      </ScrollView>
      <StickyAction isLifted={lifted > 0}>
        <View style={styles.action}>
          {problem ? (
            <Text
              style={[textStyles.note, { color: c.danger }]}
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
            >
              {problem}
            </Text>
          ) : null}
          <Button label="Send to our team" onPress={send} isLoading={isSending} />
        </View>
      </StickyAction>
      <StatusBarCover isShown={isScrolled} tone="materials" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1, paddingBottom: 24 },
  picture: { width: 160 },
  sides: { paddingHorizontal: pageEdge, gap: 20 },
  action: { gap: 8 },
});
