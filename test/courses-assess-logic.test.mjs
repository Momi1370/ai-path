import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultState, migrate, buildBackup, parseBackup } from '../js/store.js';
import { drawSpread, shuffleOptions, drawBankExam, practicalScore, toggleRubric, recordExam, examPassed, duration } from '../js/courses.js';

const seeded = (seed = 1) => () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646;
const bankOf = (counts) => Object.entries(counts).flatMap(([section, n]) => Array.from({ length: n }, (_, i) => ({ id: `${section}-${i}`, section, q: 'Q?', options: ['w', 'x', 'y', 'z'], answer: i % 4, why: 'Because.' })));
const tally = (qs) => qs.reduce((t, q) => ({ ...t, [q.section]: (t[q.section] ?? 0) + 1 }), {});

test('the bank exam is spread over the sections with at most one apart, without repeats', () => {
  for (let seed = 1; seed < 40; seed++) {
    const drawn = drawSpread(bankOf({ a: 10, b: 10, c: 10, d: 10 }), 15, seeded(seed));
    assert.equal(new Set(drawn.map((q) => q.id)).size, 15);
    assert.deepEqual(Object.values(tally(drawn)).sort(), [3, 4, 4, 4]);
  }
});

test('a small section gives all it has and the rest is shared by the others', () => {
  const t = tally(drawSpread(bankOf({ a: 2, b: 20, c: 20 }), 15, seeded(3)));
  assert.equal(t.a, 2);
  assert.deepEqual([t.b, t.c].sort(), [6, 7]);
});

test('more sections than questions: every question comes from another section', () => {
  const counts = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`s${i}`, 2]));
  assert.equal(Object.keys(tally(drawSpread(bankOf(counts), 15, seeded(5)))).length, 15);
});

test('a pool smaller than the exam is drawn whole, and the pool is not changed', () => {
  const bank = bankOf({ a: 3, b: 2 }), before = bank.map((q) => q.id);
  assert.equal(drawSpread(bank, 15, seeded()).length, 5);
  assert.deepEqual(bank.map((q) => q.id), before);
});

test('shuffled options keep the right answer right', () => {
  const q = { q: 'Q', why: 'W', options: ['w', 'x', 'y', 'z'], answer: 2 };
  const orders = new Set();
  for (let seed = 1; seed < 60; seed++) {
    const s = shuffleOptions(q, seeded(seed));
    assert.equal(s.options[s.answer], 'y');
    assert.deepEqual([...s.options].sort(), ['w', 'x', 'y', 'z']);
    orders.add(s.options.join(''));
  }
  assert.ok(orders.size > 5);
  assert.deepEqual(q.options, ['w', 'x', 'y', 'z']);
});

test('the bank exam draws, spreads and shuffles', () => {
  const drawn = drawBankExam(bankOf({ a: 10, b: 10 }), 15, seeded(11));
  assert.equal(drawn.length, 15);
  for (const q of drawn) assert.equal(q.options[q.answer], ['w', 'x', 'y', 'z'][Number(q.id.split('-')[1]) % 4]);
});

const practical = { pass: 70, rubric: [{ id: 'r1', points: 50 }, { id: 'r2', points: 30 }, { id: 'r3', points: 20 }] };

test('the practical adds up ticked points and passes at the pass mark', () => {
  let s = defaultState();
  assert.deepEqual(practicalScore(practical, s, 'c'), { points: 0, passed: false });
  s = toggleRubric(s, 'c', 'r1', new Date('2026-12-26T00:00:00Z'));
  s = toggleRubric(s, 'c', 'r3');
  assert.deepEqual(practicalScore(practical, s, 'c'), { points: 70, passed: true });
  s = toggleRubric(s, 'c', 'r3');
  assert.deepEqual(practicalScore(practical, s, 'c'), { points: 50, passed: false });
  assert.deepEqual(practicalScore(practical, s, 'other'), { points: 0, passed: false });
});

test('a tick for a rubric line that changed or went away no longer counts', () => {
  const s = toggleRubric(toggleRubric(defaultState(), 'c', 'gone'), 'c', 'r2');
  assert.equal(practicalScore(practical, s, 'c').points, 30);
});

test('a pass from the old quiz exam does not count for a course that now has a bank', () => {
  let s = recordExam(defaultState(), 'c', { score: 14, total: 15, passed: true });
  assert.equal(examPassed(s, 'c', false), true);
  assert.equal(examPassed(s, 'c', true), false);
  s = recordExam(s, 'c', { score: 9, total: 15, passed: false, bank: true });
  assert.deepEqual([s.courses.exams.c.passed, s.courses.exams.c.best, examPassed(s, 'c', true)], [true, 14, false]);
  s = recordExam(s, 'c', { score: 13, total: 15, passed: true, bank: true });
  s = recordExam(s, 'c', { score: 5, total: 15, passed: false, bank: true });
  assert.equal(examPassed(s, 'c', true), true);
  assert.deepEqual(s.courses.exams.c.bank, { best: 13, total: 15, passed: true });
});

test('practicals, proof entries and the bank result survive a backup round trip', () => {
  let s = recordExam(toggleRubric(defaultState(), 'c', 'r1'), 'c', { score: 13, total: 15, passed: true, bank: true });
  s = { ...s, proof: { name: 'Sam', entries: { c: { link: 'https://example.com/x', result: '8 of 10', cv: '' } } } };
  assert.deepEqual(parseBackup(buildBackup(s)), s);
});

test('an old save gets empty practicals and proof, with no name', () => {
  const old = { ...defaultState(), tasks: { t: true } };
  delete old.practicals;
  delete old.proof;
  const s = migrate(old);
  assert.deepEqual([s.practicals, s.proof, s.tasks], [{}, { name: '', entries: {} }, { t: true }]);
});

test('broken practical and proof data is dropped, good data kept', () => {
  const s = migrate({ ...defaultState(),
    practicals: { a: { ticked: { r1: true, r2: 'yes' }, at: '2026-12-26' }, b: 'oops', c: { ticked: null } },
    proof: { name: 7, entries: { a: { link: 'https://x.io', result: 5 }, b: 'oops' } },
    courses: { ...defaultState().courses, exams: { a: { best: 1, total: 2, passed: false, at: 'x', bank: 'oops' } } },
  });
  assert.deepEqual(s.practicals, { a: { ticked: { r1: true }, at: '2026-12-26' } });
  assert.deepEqual(s.proof, { name: '', entries: { a: { link: 'https://x.io', result: '', cv: '' } } });
  assert.deepEqual(s.courses.exams.a, { best: 1, total: 2, passed: false, at: 'x' });
});

test('a long estimate is shown in hours', () => {
  assert.deepEqual([45, 90, 120, 600, 150].map(duration), ['45 minutes', '90 minutes', '2 hours', '10 hours', '2.5 hours']);
});
