const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

/**
 * A new text size restarts the activity, after which photos cannot be picked
 * until the app is closed: expo-modules-core 57 does not register the picker
 * again, as the old activity is reported gone after the new one has resumed.
 * So the activity handles the change itself. React Native 0.86 then measures
 * the text again, and useWindowDimensions follows when the app is next resumed.
 */
function textSize(manifest) {
  const activity = AndroidConfig.Manifest.getMainActivityOrThrow({ manifest });
  const handled = activity.$['android:configChanges']?.split('|') ?? [];
  if (!handled.includes('fontScale'))
    activity.$['android:configChanges'] = [...handled, 'fontScale'].join('|');
  return manifest;
}

module.exports = (config) =>
  withAndroidManifest(config, (mod) => {
    textSize(mod.modResults.manifest);
    return mod;
  });
module.exports.textSize = textSize;
