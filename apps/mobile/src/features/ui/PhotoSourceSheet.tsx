import { useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import {
  AccessibilityInfo,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import {
  CAMERA_REFUSED,
  cameraOptions,
  canTakePhoto,
  pickFailedWords,
  type PhotoFrom,
} from '@/lib/photoFrom';
import type { LaunchOptions } from '@/lib/photoCopies';
import { launchPrepared } from '@/lib/preparePhotos';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/**
 * The camera or the library, whichever was chosen. Both answer alike, so what follows is one path:
 * the photos as they will be sent, and how many could not be read and were left out.
 */
export function launchPicker(
  from: PhotoFrom,
  library: LaunchOptions & { mediaTypes: ImagePicker.MediaType[]; exif: boolean },
) {
  return from === 'camera'
    ? launchPrepared(ImagePicker.launchCameraAsync, cameraOptions(library))
    : launchPrepared(ImagePicker.launchImageLibraryAsync, library);
}

interface PhotoSourceSheetProps {
  isVisible: boolean;
  title: string;
  /** The limits, said under the two choices. */
  note: string;
  /** Opens the camera or the library and deals with what comes back, failures included. */
  onPick: (from: PhotoFrom) => Promise<unknown>;
  onClose: () => void;
}

/** "Take a photo" or "Choose from your phone"; only the second where the camera cannot work. */
export function PhotoSourceSheet({
  isVisible,
  title,
  note,
  onPick,
  onClose,
}: PhotoSourceSheetProps) {
  const c = useColors();
  const [problem, setProblem] = useState('');
  const [isRefused, setRefused] = useState(false);
  const isBusy = useRef(false);

  const close = () => {
    setProblem('');
    setRefused(false);
    onClose();
  };

  const say = (words: string) => {
    setProblem(words);
    AccessibilityInfo.announceForAccessibility(words);
  };

  // The sheet stays up while the phone's own screen is over it: iPhone can drop a picker
  // that is opened from a sheet on its way out.
  const choose = async (from: PhotoFrom) => {
    if (isBusy.current) return;
    isBusy.current = true;
    setProblem('');
    setRefused(false);
    try {
      if (from === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        setRefused(true);
        say(CAMERA_REFUSED);
        return;
      }
      await onPick(from);
      close();
    } catch {
      say(pickFailedWords(from));
    } finally {
      isBusy.current = false;
    }
  };

  return (
    <Sheet isVisible={isVisible} title={title} onClose={close}>
      <View style={styles.body}>
        <View style={styles.tiles}>
          {canTakePhoto(Platform.OS, Platform.Version) ? (
            <Tile
              icon="camera"
              label="Take a photo"
              fill={c.action}
              ink={c.onAction}
              onPress={() => void choose('camera')}
            />
          ) : null}
          <Tile
            icon="image"
            label="Choose from your phone"
            fill={c.raised}
            ink={c.ink}
            onPress={() => void choose('library')}
          />
        </View>
        {problem ? (
          <Text style={[textStyles.note, { color: c.danger }]} accessibilityRole="alert">
            {problem}
          </Text>
        ) : null}
        {isRefused ? (
          <Button
            label="Open Settings"
            variant="secondary"
            onPress={() => void Linking.openSettings()}
          />
        ) : null}
        <Text style={[textStyles.note, { color: c.muted }]}>{note}</Text>
      </View>
    </Sheet>
  );
}

function Tile({
  icon,
  label,
  fill,
  ink,
  onPress,
}: {
  icon: IconName;
  label: string;
  fill: string;
  ink: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.tile, { backgroundColor: fill }, pressed && styles.pressed]}
    >
      <Icon name={icon} size={40} color={ink} />
      <Text style={[textStyles.rowTitle, styles.label, { color: ink }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14 },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: {
    flex: 1,
    minHeight: 148,
    padding: 14,
    gap: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  label: { textAlign: 'center' },
  pressed: { opacity: 0.8 },
});
