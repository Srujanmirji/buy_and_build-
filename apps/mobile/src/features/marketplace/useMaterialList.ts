import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';
import { router, useSegments } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { tabMethod } from '@/features/navigation/sections';
import {
  EMPTY_LIST,
  LIST_FULL,
  addItem,
  addedWords,
  listButton,
  type MaterialList,
} from './materialList';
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

/**
 * The button that puts a product on the list, or opens the list once it is there.
 * `shopId` is the shop whose own page it was tapped on.
 */
export function useListButton() {
  const { list } = useMaterialList();
  const segments = useSegments();
  return (skuCode: string, name: string, shopId?: string) =>
    listButton(list, skuCode, name, {
      open: () => openList(segments),
      add: () =>
        void materialListStore.change((current) => {
          const next = addItem(current, skuCode, shopId);
          const said = addedWords(current, next, skuCode);
          if (said) AccessibilityInfo.announceForAccessibility(said);
          // Nothing was added, so show why.
          if (said === LIST_FULL) openList(segments);
          return next;
        }),
    });
}
