import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupSections, courseSteps, nextStep, cardRank } from '../js/courses.js';
import { newIds } from '../js/review.js';
import { defaultState } from '../js/store.js';

const course = { id: 'ctx', title: 'Context' };
const index = { sections: [{ id: 'a', title: 'RAG · The problem', hash: '1' }, { id: 'b', title: 'RAG · How it works', hash: '2' }, { id: 'c', title: 'Wrap up', hash: '3' }], tasks: [{ id: 't1', title: 'Lab 1' }] };
const files = { bank: [{}], practical: { title: 'Build it', minutes: 600, pass: 70, rubric: [{ id: 'r', points: 100 }] } };
const at = (patch, more = {}) => { const s = defaultState(); return { ...s, ...more, courses: { ...s.courses, ...patch } }; };
const allRead = { 'ctx/a': '1', 'ctx/b': '2', 'ctx/c': '3' };

test('lessons are grouped by the part before the dot, and keep their number', () => {
  const groups = groupSections(index.sections);
  assert.deepEqual(groups.map((g) => [g.name, g.items.map((i) => [i.n, i.short])]), [['RAG', [[1, 'The problem'], [2, 'How it works']]], [null, [[3, 'Wrap up']]]]);
});

test('the next step goes lessons, labs, exam, practical, and then nothing', () => {
  const step = (s) => { const n = nextStep(s, course, index, files); return n && [n.kind, n.href]; };
  assert.deepEqual(step(at({})), ['lesson', '#/courses/ctx/a']);
  assert.deepEqual(step(at({ read: { 'ctx/a': '1' } })), ['lesson', '#/courses/ctx/b']);
  assert.deepEqual(step(at({ read: allRead })), ['lab', '#/courses/ctx/task/t1']);
  assert.deepEqual(step(at({ read: allRead, tasks: { 'ctx/t1': true } })), ['exam', '#/courses/ctx/exam']);
  const passed = { read: allRead, tasks: { 'ctx/t1': true }, exams: { ctx: { best: 14, total: 15, passed: true, bank: { best: 14, total: 15, passed: true } } } };
  assert.deepEqual(step(at(passed)), ['practical', '#/courses/ctx/practical']);
  assert.equal(step(at(passed, { practicals: { ctx: { ticked: { r: true } } } })), null);
});

test('a pass of the older quiz exam does not tick the exam step when there is a bank', () => {
  const old = at({ exams: { ctx: { best: 12, total: 15, passed: true } } });
  assert.equal(courseSteps(old, course, index, files).find((s) => s.key === 'exam').done, false);
  assert.equal(courseSteps(old, course, index, { bank: [], practical: null }).find((s) => s.key === 'exam').done, true);
  assert.deepEqual(courseSteps(old, course, index, { bank: [], practical: null }).map((s) => s.key), ['lessons', 'labs', 'exam']);
});

test('new cards come from what you read, then the current course, then the rest', () => {
  const cards = [{ id: 'q1', kind: 'question', ch: 1 }, { id: 'q2', kind: 'question', ch: 2 }, { id: 'x1', kind: 'question', course: 'ctx', section: 'a' }, { id: 'x2', kind: 'question', course: 'ctx', section: 'b' }, { id: 'z', kind: 'question', course: 'later', section: 'a' }];
  const s = { ...at({ read: { 'ctx/b': '2' } }), read: { 'ch-2': true } };
  assert.deepEqual(newIds(s, cards, new Date(), '', cardRank(s, 'ctx')), ['q2', 'x2', 'x1', 'q1', 'z']);
  assert.deepEqual(newIds(s, cards), ['q1', 'q2', 'x1', 'x2', 'z']);
});
