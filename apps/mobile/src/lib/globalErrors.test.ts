import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catchGlobalErrors, type ErrorSources } from './globalErrors.ts';

function app(report?: (error: Error) => void) {
  const reported: string[] = [];
  const passedOn: unknown[] = [];
  let handler: (error: unknown) => void = (error) => void passedOn.push(error);
  let reject: (id: number, rejection: unknown) => void = () => {};
  const sources: ErrorSources = {
    report: report ?? ((error) => void reported.push(error.message)),
    errorUtils: {
      getGlobalHandler: () => handler,
      setGlobalHandler: (next) => void (handler = next),
    },
    hermes: { enablePromiseRejectionTracker: (options) => void (reject = options.onUnhandled) },
  };
  catchGlobalErrors(sources);
  return {
    reported,
    passedOn,
    fail: (error: unknown) => handler(error),
    reject: (why: unknown) => reject(1, why),
  };
}

test('three different errors are reported at most, and each still reaches the handler before ours', () => {
  const { reported, passedOn, fail, reject } = app();
  fail(new Error('one'));
  fail(new Error('one'));
  reject(new Error('two'));
  reject('a name somebody typed');
  fail(new Error('four'));

  assert.deepEqual(reported, ['one', 'two', 'A string was thrown']);
  assert.equal(passedOn.length, 3);
});

test('a report that fails stops nothing and is not reported itself', () => {
  let tries = 0;
  const broken = app(() => {
    tries += 1;
    broken.fail(new Error('from the report'));
    throw new Error('cannot send');
  });
  broken.fail(new Error('one'));

  assert.equal(tries, 1);
  assert.equal(broken.passedOn.length, 2);
});
