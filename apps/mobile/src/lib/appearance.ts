import { Appearance } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export type AppearanceChoice = 'light' | 'dark' | 'system';

const KEY = 'appearance';

/** Light until the person chooses, whatever the phone is set to: the same as the website. */
export function savedAppearance(): AppearanceChoice {
  try {
    const saved = SecureStore.getItem(KEY);
    return saved === 'dark' || saved === 'system' ? saved : 'light';
  } catch {
    return 'light';
  }
}

/** The phone is told, so its own alerts, pickers and keyboard follow too. */
export function applyAppearance(choice: AppearanceChoice): void {
  Appearance.setColorScheme(choice === 'system' ? 'unspecified' : choice);
}

export function chooseAppearance(choice: AppearanceChoice): void {
  applyAppearance(choice);
  try {
    SecureStore.setItem(KEY, choice);
  } catch {
    // Not saved, it still holds until the app is closed.
  }
}
