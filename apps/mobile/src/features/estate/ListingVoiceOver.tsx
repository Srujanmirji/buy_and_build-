import { useIsFocused } from 'expo-router';
import { useVideoPlayer } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { contactPoster } from './detail/detailModel';
import { Section } from './detail/parts';

const FAILED = 'This recording can’t be played on this phone right now.';

/** The poster describing the property in their own voice; nothing when they recorded nothing. */
export function ListingVoiceOver({ listing }: { listing: PublicListing }) {
  const uri = imageUri(listing.voiceOver?.url, API_BASE_URL);
  if (!uri) return null;
  return (
    <Section title={`Hear the ${contactPoster(listing)} describe this property`}>
      <Recording uri={uri} />
    </Section>
  );
}

/** Nothing is fetched until Play. The video library plays sound alone when no picture is drawn. */
function Recording({ uri }: { uri: string }) {
  const c = useColors();
  const isFocused = useIsFocused();
  const player = useVideoPlayer(null);
  const [state, setState] = useState<'idle' | 'loading' | 'playing' | 'failed'>('idle');
  const isLoaded = useRef(false);
  const hasEnded = useRef(false);
  /** Leaving while it loads must not start it later. */
  const isWanted = useRef(false);
  useAnnounce(state === 'failed' ? FAILED : '');

  useEffect(() => {
    const fail = () => {
      isLoaded.current = false;
      isWanted.current = false;
      setState('failed');
    };
    const subscriptions = [
      player.addListener('statusChange', ({ status }) => {
        if (status === 'error') fail();
      }),
      player.addListener('playingChange', ({ isPlaying }) =>
        setState((was) => (isPlaying ? 'playing' : was === 'playing' ? 'idle' : was)),
      ),
      player.addListener('playToEnd', () => {
        hasEnded.current = true;
        setState('idle');
      }),
    ];
    return () => {
      // The player is released with the page; a load still running must not play it.
      isWanted.current = false;
      subscriptions.forEach((each) => each.remove());
    };
  }, [player]);

  useEffect(() => {
    const stop = () => {
      isWanted.current = false;
      player.pause();
      setState((was) => (was === 'loading' ? 'idle' : was));
    };
    if (!isFocused) stop();
    // With no picture drawn, Android would play on after the app is left.
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background') stop();
    });
    return () => subscription.remove();
  }, [isFocused, player]);

  const play = async () => {
    isWanted.current = true;
    if (!isLoaded.current) {
      setState('loading');
      try {
        await player.replaceAsync(uri);
      } catch {
        setState('failed');
        return;
      }
      // Left, or failed, while it loaded: the next Play loads it again.
      if (!isWanted.current) return;
      isLoaded.current = true;
      hasEnded.current = false;
    }
    if (hasEnded.current) player.replay();
    hasEnded.current = false;
    player.play();
  };

  const isPlaying = state === 'playing';
  return (
    <View style={styles.block}>
      <Button
        label={isPlaying ? 'Pause' : state === 'failed' ? 'Try again' : 'Play'}
        accessibilityLabel={
          isPlaying
            ? 'Pause the recording'
            : state === 'failed'
              ? 'Try playing the recording again'
              : 'Play the recording'
        }
        icon={isPlaying ? 'pause' : 'play'}
        variant="secondary"
        isLoading={state === 'loading'}
        onPress={isPlaying ? () => player.pause() : () => void play()}
      />
      {state === 'failed' ? (
        <Text style={[textStyles.note, { color: c.danger }]} accessibilityLiveRegion="polite">
          {FAILED}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ block: { gap: 8 } });
