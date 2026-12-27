const { AndroidConfig, withAndroidStyles } = require('expo/config-plugins');

/**
 * From Android 15, a text view breaks lines by the drawn edges of its letters,
 * but React Native 0.86 sizes the view by their spacing. A label that is a
 * fraction of a pixel wider when drawn then wraps, and its last word is hidden:
 * "1,950 sq ft" showed as "1,950 sq". This makes both use the spacing.
 * shortcut: fixed in React Native 0.88.2 (react/react-native#58280), remove when upgrading to it.
 */
const TEXT_STYLE = { name: 'AppTextView', parent: 'Widget.AppCompat.TextView' };

function wholeWords(styles) {
  const { assignStylesValue, getAppThemeGroup } = AndroidConfig.Styles;
  const withStyle = assignStylesValue(styles, {
    add: true,
    parent: TEXT_STYLE,
    name: 'android:useBoundsForWidth',
    value: 'false',
    targetApi: '35',
  });
  return assignStylesValue(withStyle, {
    add: true,
    parent: getAppThemeGroup(),
    name: 'android:textViewStyle',
    value: `@style/${TEXT_STYLE.name}`,
  });
}

module.exports = (config) =>
  withAndroidStyles(config, (mod) => ({ ...mod, modResults: wholeWords(mod.modResults) }));
module.exports.wholeWords = wholeWords;
