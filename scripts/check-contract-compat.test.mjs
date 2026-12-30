import assert from 'node:assert/strict';
import test from 'node:test';

import { compareContracts, compareRequests } from './check-contract-compat.mjs';

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const object = (required, properties) => ({ type: 'object', required, properties });
const string = { type: 'string' };
const oneOfStrings = (...values) => ({ type: 'string', enum: values });

/** A contract with one endpoint that answers `schema`. */
const contract = (schema, schemas = {}, path = '/v1/things') => ({
  paths: {
    [path]: {
      get: {
        responses: { 200: { description: 'ok', content: { 'application/json': { schema } } } },
      },
    },
  },
  components: { schemas },
});

const thing = object(['id', 'title'], { id: string, title: string, note: string });

test('the same contract has nothing to report', () => {
  const doc = contract(ref('Thing'), { Thing: thing });

  assert.deepEqual(compareContracts(doc, structuredClone(doc)), { lost: [], gained: [] });
});

test('a required response field made optional or removed is lost', () => {
  const optional = contract(ref('Thing'), {
    Thing: object(['id'], { id: string, title: string, note: string }),
  });
  const removed = contract(ref('Thing'), { Thing: object(['id'], { id: string }) });
  const base = contract(ref('Thing'), { Thing: thing });

  assert.deepEqual(compareContracts(base, optional).lost, ['GET /v1/things 200 $.title']);
  assert.deepEqual(compareContracts(base, removed).lost, ['GET /v1/things 200 $.title']);
});

test('losses are found inside arrays, allOf and nested objects', () => {
  const page = (contact) =>
    contract(object(['items'], { items: { type: 'array', items: ref('Card') } }), {
      Card: { allOf: [ref('Base'), object(['contact'], { contact })] },
      Base: object(['id'], { id: string }),
    });

  assert.deepEqual(
    compareContracts(page(object(['name'], { name: string })), page(object([], { name: string })))
      .lost,
    ['GET /v1/things 200 $.items[].contact.name'],
  );
});

test('each variant of a union keeps its own required fields', () => {
  const panel = (unlockedRequired) =>
    contract(
      { oneOf: [ref('Locked'), ref('Unlocked')] },
      {
        Locked: object(['state'], { state: oneOfStrings('locked') }),
        Unlocked: object(unlockedRequired, { state: oneOfStrings('unlocked'), phone: string }),
      },
    );

  assert.deepEqual(compareContracts(panel(['state', 'phone']), panel(['state'])).lost, [
    'GET /v1/things 200 $.phone',
  ]);
  assert.deepEqual(compareContracts(panel(['state']), panel(['state', 'phone'])).lost, []);
});

test('a single shape that becomes a union with a poorer variant is a loss', () => {
  const base = contract(ref('Thing'), { Thing: thing });
  const head = contract(
    { oneOf: [ref('Thing'), ref('Stub')] },
    { Thing: thing, Stub: object(['id'], { id: string }) },
  );

  assert.deepEqual(compareContracts(base, head).lost, ['GET /v1/things 200 $.title']);
});

test('a removed endpoint loses its required fields, and a renamed path parameter does not', () => {
  const base = contract(ref('Thing'), { Thing: thing }, '/v1/things/{id}');

  assert.deepEqual(
    compareContracts(base, contract(ref('Thing'), { Thing: thing }, '/v1/things/{thingId}')).lost,
    [],
  );
  assert.equal(compareContracts(base, { paths: {} }).lost.length, 2);
});

test('a new enum value in a response is reported, and a removed one is not', () => {
  const kind = (...values) => contract(object(['kind'], { kind: oneOfStrings(...values) }));

  assert.deepEqual(compareContracts(kind('flat', 'plot'), kind('flat', 'plot', 'villa')), {
    lost: [],
    gained: ['GET /v1/things 200 $.kind: villa'],
  });
  assert.deepEqual(compareContracts(kind('flat', 'plot'), kind('flat')).gained, []);
});

test('optional fields and a schema that contains itself are left alone', () => {
  const tree = (extra) =>
    contract(ref('Node'), {
      Node: object(['id'], {
        id: string,
        ...extra,
        children: { type: 'array', items: ref('Node') },
      }),
    });

  assert.deepEqual(compareContracts(tree({ hint: string }), tree({})), { lost: [], gained: [] });
});

/** A contract with one endpoint that takes `schema`, and optional query parameters. */
const taking = (schema, { parameters = [], method = 'post', path = '/v1/things/{id}' } = {}) => ({
  paths: {
    [path]: {
      [method]: {
        parameters,
        requestBody: { required: true, content: { 'application/json': { schema } } },
        responses: {},
      },
    },
  },
});

const body = object(['title'], { title: string, note: string, kind: oneOfStrings('flat', 'plot') });

test('a request that only takes more has nothing to report', () => {
  const wider = object([], {
    title: string,
    note: string,
    kind: oneOfStrings('flat', 'plot', 'villa'),
    extra: string,
  });

  assert.deepEqual(compareRequests(taking(body), taking(body)), []);
  assert.deepEqual(
    compareRequests(taking(body), taking(wider, { path: '/v1/things/{thingId}' })),
    [],
  );
});

test('a newly required, removed or narrowed request field is reported', () => {
  const head = object(['title', 'note'], {
    note: string,
    kind: oneOfStrings('flat'),
    title: string,
  });
  const without = object(['title'], { title: string, kind: oneOfStrings('flat', 'plot') });

  assert.deepEqual(compareRequests(taking(body), taking(head)), [
    'POST /v1/things/{id} $.note is now required',
    'POST /v1/things/{id} $.kind no longer accepts plot',
  ]);
  assert.deepEqual(compareRequests(taking(body), taking(without)), [
    'POST /v1/things/{id} $.note was removed',
  ]);
});

test('a removed request variant is reported, and an added one is not', () => {
  const flat = object(['kind'], { kind: oneOfStrings('flat') });
  const plot = object(['kind'], { kind: oneOfStrings('plot') });

  assert.deepEqual(compareRequests(taking(flat), taking({ oneOf: [plot, flat] })), []);
  assert.deepEqual(compareRequests(taking({ oneOf: [plot, flat] }), taking(flat)), [
    'POST /v1/things/{id} $.kind no longer accepts plot',
  ]);
});

test('a removed route or method, and a changed query parameter, are reported', () => {
  const query = (name, required = false) => ({ name, in: 'query', required, schema: string });

  assert.deepEqual(compareRequests(taking(body), { paths: {} }), [
    'POST /v1/things/{id} was removed',
  ]);
  assert.deepEqual(compareRequests(taking(body), taking(body, { method: 'put' })), [
    'POST /v1/things/{id} was removed',
  ]);
  assert.deepEqual(
    compareRequests(
      taking(body, { parameters: [query('city')] }),
      taking(body, { parameters: [query('page', true)] }),
    ),
    [
      'POST /v1/things/{id} query city was removed',
      'POST /v1/things/{id} query page is now required',
    ],
  );
});
