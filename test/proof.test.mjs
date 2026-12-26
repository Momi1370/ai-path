import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultState } from '../js/store.js';
import { toggleRubric, recordExam } from '../js/courses.js';
import { checkLink, cvLine, proofEntry, proofHtml, STATEMENT } from '../js/proof.js';

test('a project link must be a full http or https address', () => {
  assert.equal(checkLink(' https://github.com/sam/checker '), 'https://github.com/sam/checker');
  assert.equal(checkLink('http://example.com'), 'http://example.com/');
  for (const bad of ['', 'github.com/sam/x', 'javascript:alert(1)', 'data:text/html,x', 'ftp://example.com/x', 'https://', 'https://localhost/x', 'https://user:pw@example.com/', 'https://exa mple.com', null]) assert.equal(checkLink(bad), '', String(bad));
});

test('the CV line is the template with the result filled in, or the edited line', () => {
  assert.equal(cvLine('Built a checker: {result}.', ' 8 of 10 '), 'Built a checker: 8 of 10.');
  assert.equal(cvLine('Built a checker: {result}.', ''), 'Built a checker: {result}.');
  assert.equal(cvLine('Built a checker: {result}.', '8', 'My own words, {result}'), 'My own words, 8');
  assert.equal(cvLine('T {result}', '$& and $1'), 'T $& and $1');
  assert.equal(cvLine('T {result}', '8', '   '), 'T 8');
});

const course = { id: 'c', title: 'Course One' };
const exam = { bank: [{}], practical: { title: 'Build a checker', pass: 70, cvLine: 'Built it: {result}.', rubric: [{ id: 'r1', points: 80 }] } };
const filled = (patch = {}) => ({ ...defaultState(), proof: { name: '', entries: { c: { link: 'https://example.com/p', result: '8 of 10', cv: '', ...patch } } } });
const done = (state) => toggleRubric(recordExam(state, 'c', { score: 13, total: 15, passed: true, bank: true }), 'c', 'r1');

test('an entry is complete only with exam, practical, link and result', () => {
  const e = proofEntry(course, exam, done(filled()));
  assert.deepEqual([e.complete, e.missing], [true, []]);
  assert.deepEqual([e.cv, e.link, e.exam, e.practical], ['Built it: 8 of 10.', 'https://example.com/p', { best: 13, total: 15 }, { title: 'Build a checker', points: 80 }]);
});

test('each missing thing is named', () => {
  const empty = proofEntry(course, exam, defaultState());
  assert.equal(empty.complete, false);
  assert.deepEqual(empty.missing.map((m) => m.what), ['exam', 'practical', 'link', 'result']);
  assert.deepEqual(proofEntry(course, exam, done(filled({ link: 'javascript:alert(1)' }))).missing.map((m) => m.what), ['link']);
  assert.deepEqual(proofEntry(course, exam, done(filled({ result: '  ' }))).missing.map((m) => m.what), ['result']);
});

test('a course without a practical can never be complete and says so', () => {
  const e = proofEntry(course, { bank: null, practical: null }, done(filled()));
  assert.equal(e.complete, false);
  assert.equal(e.practical, null);
  assert.deepEqual(e.missing.map((m) => m.what), ['practical']);
  assert.match(e.missing[0].text, /no practical/i);
});

test('the proof page holds only complete entries, escapes every user value and states what it is', () => {
  const evil = '"><img src=x onerror=alert(1)><script>';
  const good = proofEntry(course, exam, done(filled({ result: evil, link: 'https://example.com/?a="b&c=<d>' })));
  const not = proofEntry({ id: 'd', title: 'UNFINISHED' }, exam, defaultState());
  const html = proofHtml([good, not], { name: evil, date: '2026-12-26' });
  assert.match(html, /^<!doctype html>/i);
  assert.doesNotMatch(html, /<img|<script|UNFINISHED/i);
  assert.doesNotMatch(html, /href="[^"]*[<>]/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.ok(html.includes(STATEMENT));
  assert.equal(STATEMENT, "Self-study based on Dataminded Academy's public course materials. Exam and practical are self-assessed. Not affiliated with or certified by Dataminded.");
  assert.match(html, /13 of 15/);
  assert.match(html, /80 of 100/);
  assert.match(html, /self-assessed/i);
  assert.doesNotMatch(html, /<link |<[a-z]+ [^>]*src=|url\(/i);
});

test('without a name the proof page carries none', () => {
  const html = proofHtml([proofEntry(course, exam, done(filled()))], { name: '  ', date: '2026-12-26' });
  assert.match(html, /<h1>Project proof<\/h1>/);
  assert.doesNotMatch(html, /class="who"/);
});
