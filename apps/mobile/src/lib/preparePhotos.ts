import type { Launch, LaunchOptions, PickedPhotos } from './photoCopies.ts';

/** iPhone: the picker makes the copies itself, all of them or none. Android: preparePhotos.android.ts. */
export async function launchPrepared(
  launch: Launch,
  options: LaunchOptions,
): Promise<PickedPhotos> {
  return { ...(await launch(options)), leftOut: 0 };
}
