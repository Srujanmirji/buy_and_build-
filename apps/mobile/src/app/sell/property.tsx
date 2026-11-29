import { Stack } from 'expo-router';
import { PostWizard } from '@/features/estate/PostWizard';

/** Post a property (screen 8): a full-screen modal; Close is the root stack's. */
export default function PostProperty() {
  return (
    <>
      <Stack.Screen options={{ title: 'Post your property' }} />
      <PostWizard />
    </>
  );
}
