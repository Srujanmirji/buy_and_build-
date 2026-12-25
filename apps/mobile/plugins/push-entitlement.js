const { withEntitlementsPlist } = require('expo/config-plugins');

/**
 * expo-notifications always adds the iPhone push entitlement. While push is
 * off (EXPO_PUBLIC_PUSH, see src/features/notifications/pushDevice.ts) the
 * build must not ask Apple for it. List this before expo-notifications in
 * app.json: Expo runs the plugin listed last first.
 */
module.exports = (config) =>
  withEntitlementsPlist(config, (mod) => {
    if (process.env.EXPO_PUBLIC_PUSH === 'true') return mod;
    const { 'aps-environment': _push, ...modResults } = mod.modResults;
    return { ...mod, modResults };
  });
