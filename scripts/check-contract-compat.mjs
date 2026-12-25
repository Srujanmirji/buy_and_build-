/**
 * Compares the API contract with the one at the merge base, because apps already
 * on phones check every answer against the contract they were built with.
 *
 *   node scripts/check-contract-compat.mjs <base-ref>
 *
 * Fails when a response loses a required field. Warns when a response enum gains
 * a value (or a union gains a variant): an older app may reject that answer, but
 * adding one is often the point of a change. Request bodies are not looked at.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { load } from 'js-yaml';

const SPEC = 'packages/contracts/openapi.yaml';
const METHODS = ['get', 'put', 'post', 'patch', 'delete'];

function resolve(doc, node) {
  let found = node;
  while (found?.$ref) {
    found = found.$ref
      .slice(2)
      .split('/')
      .reduce((at, key) => at?.[key.replaceAll('~1', '/').replaceAll('~0', '~')], doc);
  }
  return found ?? {};
}

const both = (first, second) => (first ? { allOf: [first, second] } : second);

/** A schema with its $ref followed and its allOf parts laid over each other. */
function shape(doc, node) {
  const schema = resolve(doc, node);
  const out = {
    required: new Set(schema.required),
    properties: new Map(Object.entries(schema.properties ?? {})),
    items: schema.items,
    extra:
      typeof schema.additionalProperties === 'object' ? schema.additionalProperties : undefined,
    values: schema.enum,
    variants: schema.oneOf ?? schema.anyOf,
  };
  for (const part of schema.allOf ?? []) {
    const inner = shape(doc, part);
    for (const name of inner.required) out.required.add(name);
    for (const [name, property] of inner.properties) {
      out.properties.set(name, both(out.properties.get(name), property));
    }
    out.items ??= inner.items;
    out.extra ??= inner.extra;
    out.values ??= inner.values;
    out.variants ??= inner.variants;
  }
  return out;
}

/** The shapes an answer can take: one, or one for each variant of a union. */
function alternatives(node, { variants, required, properties }) {
  if (!variants) return [{ raw: node, node }];

  const shared =
    required.size || properties.size
      ? { required: [...required], properties: Object.fromEntries(properties) }
      : undefined;
  return variants.map((raw) => ({ raw, node: both(shared, raw) }));
}

/** What tells variants apart: the properties that only ever hold one value. */
function tag(doc, node) {
  return [...shape(doc, node).properties]
    .map(([name, property]) => [name, shape(doc, property).values])
    .filter(([, values]) => values?.length === 1)
    .map(([name, values]) => `${name}=${values[0]}`)
    .join('&');
}

function matchVariant(baseDoc, headDoc, before, after, index) {
  const sameRef = before.find(({ raw }) => raw.$ref && raw.$ref === after[index].raw.$ref);
  if (sameRef) return sameRef;
  const wanted = tag(headDoc, after[index].node);
  const sameTag = wanted && before.find(({ node }) => tag(baseDoc, node) === wanted);
  if (sameTag) return sameTag;
  return before.length === after.length ? before[index] : undefined;
}

function compare(state, base, head, path) {
  const key = JSON.stringify([base, head]);
  if (state.seen.has(key)) return; // also what ends a schema that contains itself
  state.seen.add(key);

  const { baseDoc, headDoc, lost, gained } = state;
  const was = shape(baseDoc, base);
  const is = shape(headDoc, head);

  if (was.variants || is.variants) {
    const before = alternatives(base, was);
    const after = alternatives(head, is);
    if (!is.variants) {
      for (const old of before) compare(state, old.node, head, path);
      return;
    }
    after.forEach((next, index) => {
      const old = was.variants ? matchVariant(baseDoc, headDoc, before, after, index) : before[0];
      if (old) compare(state, old.node, next.node, path);
      else gained.push(`${path}: a new variant`);
    });
    return;
  }

  for (const name of was.required) {
    if (!is.required.has(name)) lost.push(`${path}.${name}`);
  }
  for (const [name, property] of was.properties) {
    // A property that has gone altogether was reported above if it was required.
    if (is.properties.has(name)) {
      compare(state, property, is.properties.get(name), `${path}.${name}`);
    }
  }
  if (was.items) compare(state, was.items, is.items ?? {}, `${path}[]`);
  if (was.extra) compare(state, was.extra, is.extra ?? {}, `${path}.*`);
  if (was.values) {
    const added = is.values?.filter((value) => !was.values.includes(value)).map(String) ?? [
      'any value',
    ];
    if (added.length > 0) gained.push(`${path}: ${added.join(', ')}`);
  }
}

/** Every response of every operation, keyed so that renaming a path parameter changes nothing. */
function responses(doc) {
  const found = new Map();
  for (const [path, item] of Object.entries(doc.paths ?? {})) {
    for (const method of METHODS) {
      for (const [status, response] of Object.entries(item[method]?.responses ?? {})) {
        for (const [type, media] of Object.entries(resolve(doc, response).content ?? {})) {
          if (!media.schema) continue;
          found.set(`${method} ${path.replace(/\{[^}]+\}/g, '{}')} ${status} ${type}`, {
            label: `${method.toUpperCase()} ${path} ${status}`,
            status,
            schema: media.schema,
          });
        }
      }
    }
  }
  return found;
}

export function compareContracts(baseDoc, headDoc) {
  const state = { baseDoc, headDoc, lost: [], gained: [], seen: new Set() };
  const after = responses(headDoc);
  for (const [key, before] of responses(baseDoc)) {
    const next = after.get(key);
    // A success answer that is gone takes its fields with it; an error nobody
    // documents any more does not.
    if (next || before.status.startsWith('2')) {
      compare(state, before.schema, next?.schema ?? {}, `${before.label} $`);
    }
  }
  return { lost: state.lost, gained: state.gained };
}

function main(baseRef) {
  if (!baseRef) throw new Error('Usage: check-contract-compat.mjs <base-ref>');

  const cwd = fileURLToPath(new URL('..', import.meta.url));
  const git = (...args) =>
    execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const mergeBase = git('merge-base', baseRef, 'HEAD').trim();
  const { lost, gained } = compareContracts(
    load(git('show', `${mergeBase}:${SPEC}`)),
    load(readFileSync(new URL(`../${SPEC}`, import.meta.url), 'utf8')),
  );

  for (const found of gained) {
    process.stdout.write(`::warning file=${SPEC},title=New response value::${found}\n`);
  }
  for (const found of lost) {
    process.stdout.write(`::error file=${SPEC},title=Required response field lost::${found}\n`);
  }
  process.stdout.write(
    `${lost.length} required fields lost, ${gained.length} new values, since ${mergeBase}\n`,
  );
  if (lost.length > 0) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv[2]);
