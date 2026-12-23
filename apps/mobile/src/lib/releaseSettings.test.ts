import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const { expo } = JSON.parse(readFileSync(new URL('../../app.json', import.meta.url), 'utf8')) as {
  expo: { version: string; android: { package: string; blockedPermissions: string[] }; plugins: unknown[] };
};

test('the store build asks for no permission it does not use', () => {
  for (const permission of [
    'android.permission.SYSTEM_ALERT_WINDOW',
    'com.android.vending.BILLING',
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
  assert.ok(expo.plugins.some((plugin) => JSON.stringify(plugin) === '["expo-router",{"sitemap":false}]'));
});

test('the update page opens this app’s own Play Store page', () => {
  const page = readFileSync(new URL('../features/update/UpdateRequired.tsx', import.meta.url), 'utf8');
  assert.ok(page.includes(`https://play.google.com/store/apps/details?id=${expo.android.package}'`));
});
