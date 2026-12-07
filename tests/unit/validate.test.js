import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HttpError } from '../../src/utils/http-error.js';
import { allowOnly, optionalBoolean, parseId, parseIntegerParam, requireText } from '../../src/utils/validate.js';

const isBadRequest = (error) => error instanceof HttpError && error.status === 400;

test('parseId converts route parameters, which are strings', () => {
  assert.equal(parseId('12'), 12);
  assert.equal(parseId(' 7 '), 7);
  assert.equal(parseId(42), 42);
});

test('parseId refuses anything that is not a positive whole number', () => {
  for (const bad of ['abc', '1.5', '-3', '0', '', '12abc', null, undefined, true, [12], {}]) {
    assert.throws(() => parseId(bad), isBadRequest, `should refuse ${JSON.stringify(bad)}`);
  }
});

test('parseIntegerParam applies the fallback and the bounds', () => {
  const options = { min: 1, max: 50, fallback: 10 };
  assert.equal(parseIntegerParam(undefined, 'perPage', options), 10);
  assert.equal(parseIntegerParam('50', 'perPage', options), 50);
  assert.throws(() => parseIntegerParam('51', 'perPage', options), isBadRequest);
  assert.throws(() => parseIntegerParam('0', 'perPage', options), isBadRequest);
  assert.throws(() => parseIntegerParam(['1', '2'], 'perPage', options), isBadRequest);
});

test('allowOnly refuses unexpected fields and non-object bodies', () => {
  assert.deepEqual(allowOnly({ title: 'x' }, ['title']), { title: 'x' });
  assert.throws(() => allowOnly({ title: 'x', published: true }, ['title']), isBadRequest);
  assert.throws(() => allowOnly(undefined, ['title']), isBadRequest);
  assert.throws(() => allowOnly([], ['title']), isBadRequest);
});

test('requireText trims and enforces presence and length', () => {
  assert.equal(requireText({ title: '  Hello  ' }, 'title', { max: 10 }), 'Hello');
  assert.throws(() => requireText({ title: '   ' }, 'title', { max: 10 }), isBadRequest);
  assert.throws(() => requireText({}, 'title', { max: 10 }), isBadRequest);
  assert.throws(() => requireText({ title: 'x'.repeat(11) }, 'title', { max: 10 }), isBadRequest);
});

test('optionalBoolean only accepts real booleans', () => {
  assert.equal(optionalBoolean({}, 'isEnding'), undefined);
  assert.equal(optionalBoolean({ isEnding: false }, 'isEnding'), false);
  assert.throws(() => optionalBoolean({ isEnding: 'true' }, 'isEnding'), isBadRequest);
});