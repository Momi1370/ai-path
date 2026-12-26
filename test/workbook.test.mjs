import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courseWorkbook } from '../tools/workbook.mjs';
import { fixture } from './helpers/course-fixture.mjs';

test('the workbook has cover, contents, lessons, examples, guides and the practical, with answers at the end', async () => {
  const html = await courseWorkbook(await fixture(), 'one');
  const at = (text) => { const i = html.indexOf(text); assert.ok(i >= 0, `missing: ${text}`); return i; };
  const order = ['Course One', 'Contents', 'Lesson of s1', 'run of s1 takes', 'Quiz s1 1?', 'Lesson of s2', 'OUR GUIDE for t1', 'Build the checker', 'The repository has a README', 'id="answers"'].map(at);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  at('Dataminded Academy');
  at('aaaaaaa');
  at('MIT licence');
  assert.doesNotMatch(html.slice(0, at('id="answers"')), /Answer:|class="correct"/);
  assert.match(html.slice(at('id="answers"')), /b\) Two/);
});

test('the workbook never holds the exam bank or the source text', async () => {
  const html = await courseWorkbook(await fixture(), 'one');
  assert.doesNotMatch(html, /BANKQUESTION|BANKWHY|UPSTREAM/);
});

test('the workbook of a course without a licence says so, and skips what a course does not have', async () => {
  const html = await courseWorkbook(await fixture({ license: null, files: { 'courses/one/exam/practical.md': null, 'courses/one/guide/t1.md': null } }), 'one');
  assert.match(html, /has no licence/);
  assert.doesNotMatch(html, /MIT|Practical exam|Lab guides/);
});

test('a course that is not ready, or unknown, is refused with its name', async () => {
  await assert.rejects(() => courseWorkbook('/nowhere', 'x'), /./);
  const dir = await fixture();
  await assert.rejects(() => courseWorkbook(dir, 'two'), /two is not a ready course/);
});
