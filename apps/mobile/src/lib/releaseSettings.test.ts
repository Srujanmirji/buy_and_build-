import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { palettes } from './theme.ts';

const { expo } = JSON.parse(readFileSync(new URL('../../app.json', import.meta.url), 'utf8')) as {
  expo: {
    version: string;
    userInterfaceStyle: string;
    backgroundColor: string;
    android: { package: string; blockedPermissions: string[] };
    ios: {
      privacyManifests?: {
        NSPrivacyAccessedAPITypes: {
          NSPrivacyAccessedAPIType: string;
          NSPrivacyAccessedAPITypeReasons: string[];
        }[];
      };
    };
    plugins: unknown[];
  };
};

test('the store build asks for no permission it does not use', () => {
  for (const permission of [
    'android.permission.SYSTEM_ALERT_WINDOW',
    'com.android.vending.BILLING',
    'android.permission.USE_BIOMETRIC',
    'android.permission.USE_FINGERPRINT',
    'android.permission.READ_EXTERNAL_STORAGE',
    'android.permission.WRITE_EXTERNAL_STORAGE',
  ]) {
    assert.ok(expo.android.blockedPermissions.includes(permission), permission);
  }
});

test('the first release is 1.0.0', () => {
  assert.equal(expo.version, '1.0.0');
});

test('the router’s own sitemap page is not in the app', () => {
  assert.ok(
    expo.plugins.some((plugin) => JSON.stringify(plugin) === '["expo-router",{"sitemap":false}]'),
  );
});

test('the update page opens this app’s own Play Store page', () => {
  const page = readFileSync(
    new URL('../features/update/UpdateRequired.tsx', import.meta.url),
    'utf8',
  );
  assert.ok(
    page.includes(`https://play.google.com/store/apps/details?id=${expo.android.package}'`),
  );
});

test('the phone’s own parts can follow the app’s light or dark, and the splash is the orange the opening screen starts on', () => {
  const colors = palettes.light.neutral;
  assert.equal(expo.userInterfaceStyle, 'automatic');
  assert.equal(expo.backgroundColor, colors.page);
  const splash = expo.plugins.find(
    (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-splash-screen',
  ) as [string, { backgroundColor: string; image: string }] | undefined;
  // Its mark is white: board P4Opening.
  assert.equal(splash?.[1].backgroundColor, colors.action);
  assert.equal(splash?.[1].image, './assets/icon/splash-mark.png');
  assert.ok(existsSync(new URL('../../assets/icon/splash-mark.png', import.meta.url)));
});

test('the iPhone app gives Apple a reason for the disk space calls in expo-file-system', () => {
  // In the built app that package's own privacy bundle is empty, so the reason is given here.
  assert.deepEqual(expo.ios.privacyManifests?.NSPrivacyAccessedAPITypes, [
    {
      NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace',
      NSPrivacyAccessedAPITypeReasons: ['E174.1'],
    },
  ]);
});
