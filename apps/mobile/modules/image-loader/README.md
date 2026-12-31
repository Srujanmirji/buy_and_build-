# image-loader (Android)

Expo's own `expo-image-loader` 57.0.1 with its later fix [expo/expo#52062](https://github.com/expo/expo/pull/52062):
each load reports one result, and a photo that cannot be read is not loaded again when the connection returns.

`expo-image-picker` and `expo-image-manipulator` find it through `ImageLoaderInterface`. `package.json` excludes the package's own copy
(`expo.autolinking.android.exclude`), so the two are never built together.

Delete this folder and that line once the installed `expo-image-loader` includes the fix (59.0.0 is the first to). On an
SDK upgrade before that, copy that SDK's loader again and add the fix to it.
