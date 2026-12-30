const { withAndroidColorsNight, AndroidConfig } = require('expo/config-plugins');

/**
 * app.json's `backgroundColor` is one colour for both themes, so in dark the
 * window behind the app would flash white. This is DARK_SURFACE in src/lib/theme.ts.
 */
module.exports = (config) =>
  withAndroidColorsNight(config, (mod) => {
    mod.modResults = AndroidConfig.Colors.assignColorValue(mod.modResults, {
      name: 'activityBackground',
      value: '#0B1B26',
    });
    return mod;
  });
