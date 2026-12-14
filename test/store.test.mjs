import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultState, migrate, createStore, buildBackup, parseBackup, localDate } from '../js/store.js';

test('a missing or odd save gives the default state', () => {
  assert.deepEqual(migrate(null), defaultState());
  assert.deepEqual(migrate({ version: 2 }), defaultState());
  assert.deepEqual(migrate('nope'), defaultState());
});

test('broken fields are reset, good ones kept', () => {
  const s = migrate({ version: 1, tasks: { a: true, b: 'yes' }, settings: { newPerDay: 7, fontScale: 1.2 }, cards: { x: { due: '2026-10-20T00:00:00.000Z' }, y: 5 }, scroll: { 'ch-1': 0.4, 'ch-2': 9 }, last: 4 });
  assert.deepEqual(s.tasks, { a: true });
  assert.equal(s.settings.newPerDay, 10);
  assert.equal(s.settings.fontScale, 1.2);
  assert.deepEqual(Object.keys(s.cards), ['x']);
  assert.deepEqual(s.scroll, { 'ch-1': 0.4 });
  assert.equal(s.last, '');
});

test('the store saves, loads and survives broken storage', () => {
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
  const store = createStore(storage);
  const s = { ...defaultState(), tasks: { t: true } };
  assert.equal(store.save(s), true);
  assert.deepEqual(store.load().tasks, { t: true });
  mem.set('aipath.v1', '{not json');
  assert.deepEqual(store.load(), defaultState());
  const blocked = createStore({ getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() {} });
  assert.equal(blocked.available, false);
  assert.equal(blocked.save(s), false);
  assert.deepEqual(blocked.load(), defaultState());
});

test('a backup round-trips and other files are refused', () => {
  const s = { ...defaultState(), watched: { abcdefghijk: true }, read: { 'ch-9': true } };
  assert.deepEqual(parseBackup(buildBackup(s)), s);
  assert.throws(() => parseBackup('{"app":"taalmaatje","version":1,"state":{}}'), /not an AI Path backup/);
  assert.throws(() => parseBackup('hello'), /not an AI Path backup/);
});

test('localDate is the local calendar day', () => {
  assert.equal(localDate(new Date(2026, 9, 5, 23, 59)), '2026-10-05');
});

test('voice, speed and where the voice stopped are kept; odd values are reset', () => {
  const s = migrate({ version: 1, audioPos: { 9: 14, 10: -1, 11: 'x' }, settings: { voice: 'emma', rate: 1.3 } });
  assert.deepEqual(s.audioPos, { 9: 14 });
  assert.equal(s.settings.voice, 'emma');
  assert.equal(s.settings.rate, 1.3);
  const bad = migrate({ version: 1, settings: { voice: 'robot', rate: 7 } });
  assert.equal(bad.settings.voice, 'heart');
  assert.equal(bad.settings.rate, 1);
});

import { defaultState as ds2, migrate as mg2, buildBackup as bb2, parseBackup as pb2 } from '../js/store.js';

test('the default state has empty course progress', () => {
  assert.deepEqual(ds2().courses, { read: {}, checks: {}, exams: {}, tasks: {} });
});

test('an old saved state without courses gets the default course progress', () => {
  const old = { ...ds2() };
  delete old.courses;
  assert.deepEqual(mg2(old).courses, { read: {}, checks: {}, exams: {}, tasks: {} });
});

test('well-shaped course progress survives, broken entries are dropped', () => {
  const s = { ...ds2(), courses: {
    read: { 'a/b': 'h1', 'a/c': 5 },
    checks: { 'a/b': { score: 2, total: 3, at: '2026-12-14' }, 'a/c': 'oops' },
    exams: { a: { best: 12, total: 15, passed: true, at: '2026-12-14' }, b: 'oops' },
    tasks: { 'a/t': true, 'a/u': 'yes' },
  } };
  const m = mg2(s).courses;
  assert.deepEqual(m.read, { 'a/b': 'h1' });
  assert.deepEqual(Object.keys(m.checks), ['a/b']);
  assert.deepEqual(Object.keys(m.exams), ['a']);
  assert.deepEqual(m.tasks, { 'a/t': true });
});

test('a backup made before courses existed restores without error', () => {
  const old = { ...ds2() };
  delete old.courses;
  const restored = pb2(bb2(old));
  assert.deepEqual(restored.courses, { read: {}, checks: {}, exams: {}, tasks: {} });
});
