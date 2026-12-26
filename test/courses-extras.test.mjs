import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseIdeas, buildIdeas, buildVideos } from '../tools/courses/extras.mjs';
import { search } from '../js/search.js';

const lessons = new Map([['one/s1', 'First lesson'], ['one/s2', 'Second lesson']]);
const idea = (title, { lesson = 'one/s1', what = 'A thing.', how = 'It works.', example = 'Like `this`.' } = {}) => `## ${title}\nlesson: ${lesson}\nWhat: ${what}\nHow: ${how}\nExample: ${example}\n`;
const doc = (...ideas) => `# Group one | g1\n\n${ideas.join('\n')}`;

test('ideas are read in groups, with a stable id for each', () => {
  const [g] = parseIdeas(doc(idea('MCP (Model Context Protocol)'), idea('pass@k and pass^k')));
  assert.deepEqual([g.id, g.title, g.ideas.map((x) => x.id)], ['g1', 'Group one', ['mcp', 'pass-at-k-and-pass-hat-k']]);
  assert.throws(() => parseIdeas(doc(idea('X')) + 'a stray line'), /cannot read the line/);
  assert.throws(() => parseIdeas(idea('X')), /before the first group/);
});

test('ideas are rendered, linked to their lesson and searchable', () => {
  const { data, search: entries, problems } = buildIdeas(doc(idea('Harness', { what: 'Code <b>around</b> the model.' })), lessons);
  assert.deepEqual(problems, []);
  const x = data.groups[0].ideas[0];
  assert.deepEqual([x.course, x.section, x.lesson], ['one', 's1', 'First lesson']);
  assert.match(x.example, /<code>this<\/code>/);
  assert.doesNotMatch(x.what, /<b>/);
  assert.deepEqual([entries[0].idea, entries[0].group, entries[0].title], ['harness', 'g1', 'Harness']);
  assert.doesNotMatch(entries[0].text, /`/);
});

test('mistakes in the ideas are reported', () => {
  const { problems } = buildIdeas(doc(idea('A'), idea('A'), idea('B', { lesson: 'one/zz' }), '## C\nlesson: one/s1\nWhat: x\nHow: y\n', idea('D', { how: 'word '.repeat(200) })), lessons);
  const text = problems.join('\n');
  for (const re of [/"A" is there twice/, /"B" points at an unknown lesson/, /"C" has no example/, /"D" has \d+ words/]) assert.match(text, re);
});

test('searching for a word finds its short explanation first', () => {
  const lesson = { course: 'one', section: 's1', title: 'The harness step by step', text: 'harness '.repeat(9) };
  const { search: entries } = buildIdeas(doc(idea('Harness')), lessons);
  assert.equal(search([lesson, ...entries], 'harness')[0].entry.idea, 'harness');
});

test('videos get the titles of their course and lesson, in course order', () => {
  const v = { id: 'abcdefghijk', title: 'T', source: 'S', duration: '1:02:03', year: 2025, lesson: 's2', why: 'Because.' };
  const courses = [{ id: 'zero', title: 'Zero' }, { id: 'one', title: 'One' }];
  const { data, problems } = buildVideos({ courses: { one: [v] } }, courses, lessons);
  assert.deepEqual(problems, []);
  assert.deepEqual(data.courses.map((c) => [c.id, c.title, c.videos[0].section, c.videos[0].lesson]), [['one', 'One', 's2', 'Second lesson']]);
  const bad = buildVideos({ courses: { one: [v, v, { ...v, id: 'short', why: '', duration: 'long', lesson: 'q' }], nope: [] } }, courses, lessons).problems.join('\n');
  for (const re of [/unknown course nope/, /is there twice/, /has a bad id/, /has no why/, /has no duration/, /unknown lesson "q"/]) assert.match(bad, re);
});
