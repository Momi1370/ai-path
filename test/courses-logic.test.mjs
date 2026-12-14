import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultState } from '../js/store.js';
import { PASS_MARK, EXAM_SIZE, CHECK_SIZE, passCount, drawExam, scoreAnswers, recordExam, recordCheck, markRead, toggleTask, sectionFlags, courseProgress, courseStates, nextSection } from '../js/courses.js';

const index = { sections: [{ id: 's1', hash: 'h1', noteStale: false }, { id: 's2', hash: 'h2', noteStale: true }], tasks: [{ id: 't1' }, { id: 't2' }] };
const withCourses = (patch) => { const s = defaultState(); return { ...s, courses: { ...s.courses, ...patch } }; };

test('the constants are the spec values', () => {
  assert.deepEqual([PASS_MARK, EXAM_SIZE, CHECK_SIZE], [0.8, 15, 3]);
});

test('the pass mark rounds up: 80 percent of 12 needs 10', () => {
  assert.equal(passCount(12), 10);
  assert.equal(passCount(15), 12);
  assert.equal(passCount(3), 3);
});

test('an exam with fewer questions than the size draws all of them, once each', () => {
  const qs = Array.from({ length: 8 }, (_, i) => ({ id: `q${i}`, answer: 0 }));
  const drawn = drawExam(qs, EXAM_SIZE, Math.random);
  assert.equal(drawn.length, 8);
  assert.equal(new Set(drawn.map((q) => q.id)).size, 8);
});

test('an exam draws exactly the size from a bigger pool, without repeats, and does not change the pool', () => {
  const qs = Array.from({ length: 40 }, (_, i) => ({ id: `q${i}` }));
  const copy = qs.map((q) => q.id);
  const drawn = drawExam(qs, EXAM_SIZE, Math.random);
  assert.equal(drawn.length, 15);
  assert.equal(new Set(drawn.map((q) => q.id)).size, 15);
  assert.deepEqual(qs.map((q) => q.id), copy);
});

test('the draw follows the random source it is given', () => {
  const qs = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
  assert.deepEqual(drawExam(qs, 4, () => 0).map((q) => q.id), drawExam(qs, 4, () => 0).map((q) => q.id));
});

test('scoring counts right answers, treats a missing answer as wrong, and applies the pass mark', () => {
  const qs = Array.from({ length: 5 }, () => ({ answer: 1 }));
  assert.deepEqual(scoreAnswers(qs, [1, 1, 1, 1, 0]), { score: 4, total: 5, passed: true });
  assert.deepEqual(scoreAnswers(qs, [1, 1, 1, undefined, 0]), { score: 3, total: 5, passed: false });
});

test('a worse second exam keeps the best score; passing stays passed', () => {
  const at = new Date('2026-12-14T10:00:00Z');
  let s = recordExam(defaultState(), 'c', { score: 13, total: 15, passed: true }, at);
  s = recordExam(s, 'c', { score: 8, total: 15, passed: false }, new Date('2026-12-15T10:00:00Z'));
  assert.deepEqual(s.courses.exams.c, { best: 13, total: 15, passed: true, at: '2026-12-15T10:00:00.000Z' });
});

test('a better second exam replaces the best', () => {
  let s = recordExam(defaultState(), 'c', { score: 8, total: 15, passed: false }, new Date());
  s = recordExam(s, 'c', { score: 14, total: 15, passed: true }, new Date());
  assert.equal(s.courses.exams.c.best, 14);
  assert.equal(s.courses.exams.c.passed, true);
});

test('a check result is stored under course/section', () => {
  const s = recordCheck(defaultState(), 'c', 's1', { score: 2, total: 3 }, new Date('2026-12-14T10:00:00Z'));
  assert.deepEqual(s.courses.checks['c/s1'], { score: 2, total: 3, at: '2026-12-14T10:00:00.000Z' });
});

test('marking read stores the source hash; unmarking removes it', () => {
  let s = markRead(defaultState(), 'c', { id: 's1', hash: 'h1' }, true);
  assert.equal(s.courses.read['c/s1'], 'h1');
  s = markRead(s, 'c', { id: 's1', hash: 'h1' }, false);
  assert.equal('c/s1' in s.courses.read, false);
});

test('toggling a task flips it', () => {
  let s = toggleTask(defaultState(), 'c', 't1');
  assert.equal(s.courses.tasks['c/t1'], true);
  s = toggleTask(s, 'c', 't1');
  assert.equal('c/t1' in s.courses.tasks, false);
});

test('a section read before its source changed is flagged changed-since-read', () => {
  const s = withCourses({ read: { 'c/s1': 'OLD' } });
  assert.deepEqual(sectionFlags(s, 'c', index.sections[0]), { read: true, changedSinceRead: true, noteStale: false });
  assert.deepEqual(sectionFlags(withCourses({ read: { 'c/s1': 'h1' } }), 'c', index.sections[0]), { read: true, changedSinceRead: false, noteStale: false });
  assert.deepEqual(sectionFlags(defaultState(), 'c', index.sections[1]), { read: false, changedSinceRead: false, noteStale: true });
});

test('progress counts only sections and tasks that still exist', () => {
  const s = withCourses({ read: { 'c/s1': 'h1', 'c/gone': 'x' }, tasks: { 'c/t2': true, 'c/old': true }, exams: { c: { best: 13, total: 15, passed: true, at: 'x' } } });
  assert.deepEqual(courseProgress(s, 'c', index), { read: 1, total: 2, tasksDone: 1, tasksTotal: 2, examPassed: true });
});

test('course states: done, current, next, later and coming', () => {
  const catalog = { courses: [{ id: 'a', state: 'ready' }, { id: 'b', state: 'ready' }, { id: 'c', state: 'ready' }, { id: 'd', state: 'coming' }] };
  assert.deepEqual(courseStates(catalog, defaultState()), { a: 'current', b: 'next', c: 'later', d: 'coming' });
  const passed = withCourses({ exams: { a: { best: 13, total: 15, passed: true, at: 'x' } } });
  assert.deepEqual(courseStates(catalog, passed), { a: 'done', b: 'current', c: 'next', d: 'coming' });
});

test('the next section is the first unread one, or null when all are read', () => {
  assert.equal(nextSection('c', index, withCourses({ read: { 'c/s1': 'h1' } })), 's2');
  assert.equal(nextSection('c', index, defaultState()), 's1');
  assert.equal(nextSection('c', index, withCourses({ read: { 'c/s1': 'h1', 'c/s2': 'h2' } })), null);
});
