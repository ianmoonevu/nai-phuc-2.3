import test from 'node:test';
import assert from 'node:assert/strict';
import { checkFormGuard, recordFormSubmit } from '../src/lib/formGuard.ts';

test('honeypot field triggers silentDrop', () => {
  const result = checkFormGuard('test_form', 'http://spam.example', 15000, 100000);
  assert.equal(result.allowed, false);
  assert.equal(result.silentDrop, true);
});

test('cooldown blocks rapid duplicate submissions and allows after window', () => {
  const store = new Map();
  globalThis.sessionStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };

  assert.equal(checkFormGuard('rfq', '', 15000, 100000).allowed, true);
  recordFormSubmit('rfq', 100000);
  const blocked = checkFormGuard('rfq', '', 15000, 105000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.silentDrop, undefined);
  assert.match(blocked.message, /10 seconds/);
  assert.equal(checkFormGuard('rfq', '', 15000, 116000).allowed, true);
});
