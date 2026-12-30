import { useEffect, useRef, useState } from 'react';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PortfolioItem } from '@buybuild/contracts/types';
import { jobSaid, jobWords } from '@/features/trades/pastWork';
import { usePastWork } from '@/features/trades/useProviders';
import { Badge } from '@/features/ui/Badge';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { Photo } from '@/features/ui/Photo';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ScreenState } from '@/features/ui/ScreenState';
import { ApiError } from '@/lib/api';
import { API_BASE_URL } from '@/lib/config';
import { useReduceMotion } from '@/lib/motion';
import { imageUri } from '@/lib/images';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const MAX_ZOOM = 3;
/** The photo area as `photos/[code]` draws it, on a 412 by 915 frame. */
const MEDIA = { width: 412, height: 915, photo: 560 };

const close = () => (router.canGoBack() ? router.back() : router.replace('/services'));

/** The full-screen viewer of a business's past work: swipe, pinch to zoom, or Previous and Next. */
export default function WorkViewer() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { code = '', index } = useLocalSearchParams<{ code: string; index?: string }>();
  const work = usePastWork(code);

  // Drawn only once there are jobs, so the pager opens on the one that was tapped.
  if (work.data && work.data.length > 0) {
    return <Viewer work={work.data} start={Number(index) || 0} />;
  }
  // Gone or paused: the business's own page says so.
  if (work.error instanceof ApiError && work.error.status === 404) {
    return <Redirect href={`/services/${code}`} />;
  }
  return (
    <View style={[styles.screen, { backgroundColor: c.page, paddingTop: insets.top + 8, paddingBottom: insets.bottom }]}>
      <StatusBar style="auto" />
      <View style={[styles.bar, { paddingLeft: 8 + insets.left }]}>
        <RoundIconButton icon="close" label="Close photos" onPress={close} variant="plain" />
      </View>
      {work.error ? (
        <LoadFailed
          error={work.error}
          title="Couldn’t load their work"
          onRetry={() => void work.refetch()}
        />
      ) : work.data ? (
        <ScreenState
          kind="empty"
          title="No past work yet"
          message="This business has not added any photos of its work."
        />
      ) : (
        <View style={styles.loading}>
          <LoadingSkeleton label="Loading photos" variant="full" count={1} />
        </View>
      )}
    </View>
  );
}

function Viewer({ work, start }: { work: PortfolioItem[]; start: number }) {
  const c = useColors();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isReduced = useReduceMotion();
  const first = Math.min(Math.max(start, 0), work.length - 1);
  const [current, setCurrent] = useState(first);
  const pages = useRef<FlatList<PortfolioItem>>(null);
  const mediaHeight = Math.round(
    Math.min((width * MEDIA.photo) / MEDIA.width, (height * MEDIA.photo) / MEDIA.height),
  );
  const job = work[current] ?? work[0];

  // Pages are one window wide, so folding or unfolding leaves the old offset between two.
  const pagedWidth = useRef(width);
  useEffect(() => {
    if (pagedWidth.current === width) return;
    pagedWidth.current = width;
    pages.current?.scrollToIndex({ index: current, animated: false });
  }, [width, current]);

  const go = (next: number) => {
    setCurrent(next);
    pages.current?.scrollToIndex({ index: next, animated: !isReduced });
  };
  const words = job ? jobWords(job) : '';

  return (
    <View style={[styles.screen, { backgroundColor: c.page, paddingTop: insets.top }]}>
      <StatusBar style="auto" />
      <View
        style={[
          styles.bar,
          styles.top,
          { paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right },
        ]}
      >
        <RoundIconButton icon="close" label="Close photos" onPress={close} />
        <Text style={[textStyles.label, { color: c.ink }]} accessibilityLiveRegion="polite">
          {current + 1} of {work.length}
        </Text>
      </View>
      <View style={{ height: mediaHeight, backgroundColor: c.surface }}>
        <FlatList
          ref={pages}
          data={work}
          horizontal
          pagingEnabled
          initialScrollIndex={first}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          keyExtractor={(item) => item.id}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(event) =>
            setCurrent(Math.round(event.nativeEvent.contentOffset.x / width))
          }
          renderItem={({ item }) => (
            // Pinch to zoom: the system scroll view does it on iPhone.
            <ScrollView
              keyboardShouldPersistTaps="handled"
              style={{ width, height: mediaHeight }}
              maximumZoomScale={MAX_ZOOM}
              centerContent
            >
              <Page job={item} width={width} height={mediaHeight} />
            </ScrollView>
          )}
        />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.about,
          {
            paddingBottom: work.length > 1 ? 16 : insets.bottom + 32,
            paddingLeft: pageEdge + insets.left,
            paddingRight: pageEdge + insets.right,
          },
        ]}
      >
        {job ? (
          <View style={styles.words} accessibilityLiveRegion="polite">
            <Text style={[textStyles.titleSmall, { color: c.ink }]} accessibilityRole="header">
              {job.title}
            </Text>
            <Badge label={String(job.year)} tone="tint" />
            {words ? (
              <Text style={[textStyles.bodySmall, { color: c.muted }]}>{words}</Text>
            ) : null}
            {job.description ? (
              <Text style={[textStyles.body, { color: c.ink }]} selectable>
                {job.description}
              </Text>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
      {/* Outside the scroll view, so they are never under the system bar. */}
      {work.length > 1 ? (
        <View
          style={[
            styles.steps,
            {
              paddingBottom: insets.bottom + 12,
              paddingLeft: pageEdge + insets.left,
              paddingRight: pageEdge + insets.right,
            },
          ]}
        >
          <RoundIconButton
            icon="chevronLeft"
            label="Previous photo"
            variant="viewer"
            onPress={() => go(current - 1)}
            isDisabled={current === 0}
          />
          <RoundIconButton
            icon="chevronRight"
            label="Next photo"
            variant="viewer"
            onPress={() => go(current + 1)}
            isDisabled={current >= work.length - 1}
          />
        </View>
      ) : null}
    </View>
  );
}

/** One photo, filling the frame; a tap shows all of it. A job without one keeps its place. */
function Page({ job, width, height }: { job: PortfolioItem; width: number; height: number }) {
  const [isWhole, setWhole] = useState(false);
  const uri = imageUri(job.imageUrl, API_BASE_URL);
  if (uri === null) {
    return (
      <View style={{ width, height }}>
        <Photo source={null} iconSize={40} emptyLabel="No photo for this job" />
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => setWhole((whole) => !whole)}
      accessibilityRole="imagebutton"
      accessibilityLabel={jobSaid(job)}
      accessibilityHint={isWhole ? 'Fills the screen’s width' : 'Shows the whole photo'}
    >
      <Image
        source={{ uri }}
        style={{ width, height }}
        resizeMode={isWhole ? 'contain' : 'cover'}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: { alignItems: 'flex-start' },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  loading: { padding: pageEdge },
  about: { paddingTop: 16, gap: 16 },
  words: { gap: 8 },
  steps: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, paddingTop: 12 },
});
