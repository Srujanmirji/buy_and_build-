import { useSyncExternalStore } from 'react';
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { tabMethod } from '@/features/navigation/sections';
import { EMPTY_LIST, type MaterialList } from './materialList';
import { createMaterialListStore } from './materialListStore';

/** The list on this phone. Apart from the session, which clears it, so there is no cycle. */
export const materialListStore = createMaterialListStore(SecureStore, 'material_list');

/** `isRead` is false for the moment before the phone has answered. */
export function useMaterialList(): { list: MaterialList; isRead: boolean } {
  const held = useSyncExternalStore(materialListStore.subscribe, materialListStore.snapshot);
  return { list: held ?? EMPTY_LIST, isRead: held !== null };
}

/** The List tab, from wherever the person is. */
export function openList(segments: readonly string[]): void {
  router[tabMethod(segments, 'materials')]('/(materials)/(list)/material-list', {
    withAnchor: true,
  });
}
