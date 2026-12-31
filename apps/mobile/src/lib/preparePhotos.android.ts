// The iPhone app is built without this package, and importing it there would stop the app as it starts.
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
  return launchCopies(launch, options, (uri) => ImageManipulator.manipulate(uri) as Opened);
}
