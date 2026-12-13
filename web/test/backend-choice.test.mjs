import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseBackend } from '../src/shared/backendChoice.ts';

test('standalone runs have no random backend choice', () => {
  assert.equal(chooseBackend(false, undefined, () => { throw Error('unexpected draw'); }), null);
});

test('comparison chooses either backend and keeps the choice for the tab', () => {
  for (const [seed, expected] of [[0.1, 'rust'], [0.8, 'dotnet']]) {
    const data = new Map();
    const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
    assert.equal(chooseBackend(true, storage, () => seed), expected);
    assert.equal(chooseBackend(true, storage, () => { throw Error('unexpected redraw'); }), expected);
  }
});
