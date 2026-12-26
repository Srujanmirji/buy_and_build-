import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { Icon, type IconName } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { isOffline } from '@/lib/network';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const CHECKS: readonly { icon: IconName; words: string }[] = [
  { icon: 'wifi', words: 'Mobile data or Wi-Fi is turned on' },
  { icon: 'block', words: 'Flight mode is off' },
  { icon: 'clock', words: 'If all is fine, wait a minute' },
];

interface SearchErrorProps {
  error: unknown;
  /** "Couldn’t load homes for sale". */
  title: string;
  /** What the search is still narrowed by, shown so nobody thinks it was lost. */
  kept: readonly string[];
  onRetry: () => void;
}

/** The results did not load: Try again, what was kept, and what to check. */
export function SearchError({ error, title, kept, onRetry }: SearchErrorProps) {
  const c = useColors();
  const isOff = isOffline(error);

  return (
    <View>
      <HousePanel
        look="danger"
        icon={isOff ? 'offline' : 'warning'}
        title={isOff ? 'You seem to be offline' : title}
        message={
          isOff
            ? 'Check your internet, then try again.'
            : 'Something went wrong. Try again in a moment.'
        }
        isAlert
      >
        <Button label="Try again" onPress={onRetry} />
      </HousePanel>
      {kept.length > 0 ? (
        <OverlapCard>
          <SectionTitle title="Your search is safe" detail="We kept these for you." />
          <View style={styles.tags} accessibilityLabel="Filters kept">
            {kept.map((label) => (
              <View key={label} style={[styles.tag, { backgroundColor: c.tint }]}>
                <Text style={[textStyles.noteStrong, { color: c.ink }]}>{label}</Text>
              </View>
            ))}
          </View>
        </OverlapCard>
      ) : null}
      <OverlapCard>
        <SectionTitle title="Things to check" />
        {CHECKS.map(({ icon, words }) => (
          <View key={words} style={styles.check}>
            <Icon name={icon} size={21} color={c.ink} />
            <Text style={[textStyles.body, styles.words, { color: c.ink }]}>{words}</Text>
          </View>
        ))}
      </OverlapCard>
    </View>
  );
}

const styles = StyleSheet.create({
  tags: { marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  check: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 12 },
  words: { flex: 1 },
});
