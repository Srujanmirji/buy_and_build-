const { withAndroidManifest } = require('expo/config-plugins');

/**
 * The photo picker asks for CAMERA, so Google Play assumes a camera is needed
 * and hides the app from devices without one. Every camera path also takes a
 * photo from the phone, so say the camera is optional.
 */
const OPTIONAL = ['android.hardware.camera', 'android.hardware.camera.autofocus'];

function cameraOptional(manifest) {
  const others = (manifest['uses-feature'] ?? []).filter(
    (feature) => !OPTIONAL.includes(feature.$['android:name']),
  );
  const optional = OPTIONAL.map((name) => ({
    $: { 'android:name': name, 'android:required': 'false' },
  }));
  return { ...manifest, 'uses-feature': [...others, ...optional] };
}

module.exports = (config) =>
  withAndroidManifest(config, (mod) => ({
    ...mod,
    modResults: { ...mod.modResults, manifest: cameraOptional(mod.modResults.manifest) },
  }));
module.exports.cameraOptional = cameraOptional;
