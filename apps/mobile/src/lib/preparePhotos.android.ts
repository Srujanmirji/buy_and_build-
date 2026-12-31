// The iPhone app is built without the manipulator, and importing it there would stop the app as it starts.
import { File, Paths } from 'expo-file-system';
import { ImageManipulator } from 'expo-image-manipulator';
import {
  launchCopies,
  type Launch,
  type LaunchOptions,
  type Opened,
  type PickedPhotos,
} from './photoCopies';

export function launchPrepared(launch: Launch, options: LaunchOptions): Promise<PickedPhotos> {
  // The package names the formats with an enum, SaveFormat, of the same words.
  return launchCopies(
    launch,
    options,
    (uri) => ImageManipulator.manipulate(uri) as Opened,
    discardDuplicate,
  );
}

/** Only ever a file in the app's own cache, so that no picker can make this delete someone's photo. */
function discardDuplicate(uri: string) {
  if (uri.startsWith(Paths.cache.uri)) new File(uri).delete();
}
