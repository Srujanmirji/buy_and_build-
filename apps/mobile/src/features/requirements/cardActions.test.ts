import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import * as requirementState from './requirementState.ts';

interface Drawn {
  type: unknown;
  props: Record<string, unknown>;
}

const anything = (): unknown =>
  new Proxy(function () {}, { get: () => anything(), apply: () => anything() });

/** Runs one file with the phone stood in for: node tests cannot load React Native. */
function load(file: string, stands: Record<string, object>) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      jsxFactory: 'h',
      jsxFragmentFactory: 'null',
      target: ts.ScriptTarget.ES2022,
    },
  });
  const h = (type: unknown, given: object | null, ...children: unknown[]): Drawn => ({
    type,
    props: { ...given, children },
  });
  const exports: Record<string, (props: object) => Drawn> = {};
  new Function('require', 'exports', 'h', outputText)(
    (name: string) => stands[name] ?? anything(),
    exports,
    h,
  );
  return exports;
}

const all = (each: unknown): Drawn[] => {
  if (Array.isArray(each)) return each.flatMap(all);
  if (typeof each !== 'object' || each === null || !('props' in each)) return [];
  return [each as Drawn, ...all((each as Drawn).props.children)];
};

/** One card's row of actions, on an account that is blocked or not. `did` is what got through. */
function card(isBlocked: boolean) {
  const phone = { asked: 0, did: [] as string[] };
  const slots: unknown[] = [];
  let slot = 0;
  const { CardActions } = load('./CardActions.tsx', {
    react: {
      useState: (initial: unknown) => {
        const mine = slot++;
        if (!(mine in slots)) slots[mine] = initial;
        return [slots[mine], (value: unknown) => void (slots[mine] = value)];
      },
    },
    'react-native': { StyleSheet: { create: (styles: object) => styles } },
    'expo-router': { router: { push: () => phone.did.push('open the form') } },
    '@/features/account/BlockedSheet': {
      useBlockedGate: () => ({
        stop: () => {
          phone.asked += 1;
          return isBlocked;
        },
        sheet: null,
      }),
    },
    './DeleteSheet': { DeleteSheet: 'DeleteSheet' },
    './requirementState': requirementState,
    './useRequirements': {
      useUpdateRequirement: () => ({ isPending: false, mutate: () => phone.did.push('write') }),
    },
  });
  const draw = () => {
    slot = 0;
    return all(CardActions?.({ requirement: { id: 'r', status: 'open' }, all: [], title: 'T' }));
  };
  const press = (label: string) =>
    (draw().find((each) => each.props.label === label)?.props.onPress as () => void)();
  const isAskingToDelete = () =>
    draw().find((each) => each.type === 'DeleteSheet')?.props.isVisible;
  return { phone, press, isAskingToDelete };
}

test('a blocked account is told why on tap, and nothing is changed', () => {
  const { phone, press, isAskingToDelete } = card(true);
  press('Change');
  press('Close');
  press('Delete');
  assert.deepEqual(phone.did, []);
  assert.equal(isAskingToDelete(), false);
  assert.equal(phone.asked, 3);
});

test('anyone else changes, closes and deletes as before', () => {
  const { phone, press, isAskingToDelete } = card(false);
  press('Change');
  press('Close');
  press('Delete');
  assert.deepEqual(phone.did, ['open the form', 'write']);
  assert.equal(isAskingToDelete(), true);
});

test('a blocked account is told why on Answer, before writing a word', () => {
  const answering: unknown[] = [];
  const { RequirementResponses } = load('./RequirementResponses.tsx', {
    react: { useState: (initial: unknown) => [initial, (value: unknown) => answering.push(value)] },
    'react-native': { StyleSheet: { create: (styles: object) => styles } },
    '@/features/account/BlockedSheet': {
      useBlockedGate: () => ({ stop: () => true, sheet: null }),
    },
    './useRequirements': {
      useRequirementResponses: () => ({ data: [{ id: 'a' }], error: null, isPending: false }),
    },
  });
  const drawn = all(RequirementResponses?.({ requirement: { id: 'r', status: 'open' } }));
  (drawn.find((each) => each.props.onAnswer)?.props.onAnswer as () => void)();
  // Only the old notice may be cleared: nothing opens the answer sheet.
  assert.deepEqual(answering, []);
});
