import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildCourses } from '../tools/courses/build.mjs';

const words = (n) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');
const note = (section, hash, extra = '') => `---\nsection: ${section}\nsource_hash: ${hash}\n---\n\n## Lesson\n\n${words(200)} ${extra}\n\n## Cards\n\n- What is A? :: Thing A.\n- What is B? :: Thing B.\n- What is C? :: Thing C.\n\n## Quiz\n\n${[1, 2, 3].map((n) => `${n}. Q${n}?\n   - a) One\n   - b) Two\n   - c) Three\n   Answer: b`).join('\n\n')}\n`;

async function plan({ notes = {}, source = 'Source text of the first section.' } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'build-'));
  const w = async (p, text) => { await mkdir(join(dir, p, '..'), { recursive: true }); await writeFile(join(dir, p), text); };
  const course = (id, state, prerequisites = []) => ({ id, title: `Title ${id}`, level: 'mid', summary: 'Summary.', state, prerequisites, repo: `datamindedacademy/${id}`, license: 'MIT', ...(state === 'ready' ? { extractor: 'outline-cards' } : {}) });
  await w('courses/catalog.json', JSON.stringify({ courses: [course('one', 'ready'), course('two', 'coming', ['one'])] }));
  await w('courses/sources.lock.json', JSON.stringify({ one: { repo: 'datamindedacademy/one', commit: 'abc123', date: '2026-12-01T00:00:00+01:00', sections: { s1: 'h1', s2: 'h2' }, tasks: { t1: 'x' } } }));
  await w('courses/one/source/index.json', JSON.stringify({ sections: [{ id: 's1', title: 'First', order: 0, files: ['slides/a.md', 'slides/b.md'], hash: 'h1' }, { id: 's2', title: 'Second', order: 1, files: ['slides/c.md'], hash: 'h2' }] }));
  await w('courses/one/source/s1.md', source);
  await w('courses/one/source/s2.md', 'Second section text with [a link](docs/x.md).');
  await w('courses/one/tasks/index.json', JSON.stringify({ tasks: [{ id: 't1', title: 'Lab one', file: 'lab/one/README.md', hash: 'x' }] }));
  await w('courses/one/tasks/t1.md', '# Lab one\n\nDo the thing.');
  for (const [id, text] of Object.entries(notes)) await w(`courses/one/study/${id}.md`, text);
  return dir;
}
const out = () => mkdtemp(join(tmpdir(), 'out-'));
const json = async (dir, p) => JSON.parse(await readFile(join(dir, 'content/courses', p), 'utf8'));

test('builds the catalog, a course index, section pages and task pages', async () => {
  const planDir = await plan({ notes: { s1: note('s1', 'h1') } }), outDir = await out();
  await buildCourses({ planDir, outDir });
  const cat = await json(outDir, 'catalog.json');
  assert.deepEqual(cat.courses.map((c) => [c.id, c.state, c.sections, c.tasks]), [['one', 'ready', 2, 1], ['two', 'coming', 0, 0]]);
  assert.equal(cat.courses[0].commit, 'abc123');
  assert.equal(cat.courses[0].license, 'MIT');
  const index = await json(outDir, 'one/index.json');
  assert.deepEqual(index.sections.map((s) => [s.id, s.hasNote, s.noteStale]), [['s1', true, false], ['s2', false, false]]);
  assert.deepEqual(index.tasks, [{ id: 't1', title: 'Lab one' }]);
  const s1 = await json(outDir, 'one/s/s1.json');
  assert.match(s1.sourceHtml, /Source text of the first section/);
  assert.equal(s1.sourceUrl, 'https://github.com/datamindedacademy/one/blob/abc123/slides/a.md');
  assert.equal(s1.quiz.length, 3);
  assert.equal(s1.quiz[0].id, 'one/s1#1');
  assert.equal(s1.quiz[0].answer, 1);
  const t1 = await json(outDir, 'one/t/t1.json');
  assert.match(t1.html, /Do the thing/);
  assert.equal(t1.url, 'https://github.com/datamindedacademy/one/blob/abc123/lab/one/README.md');
});

test('a relative link in the source points at the repository file at that commit', async () => {
  const planDir = await plan(), outDir = await out();
  await buildCourses({ planDir, outDir });
  const s2 = await json(outDir, 'one/s/s2.json');
  assert.match(s2.sourceHtml, /href="https:\/\/github\.com\/datamindedacademy\/one\/blob\/abc123\/docs\/x\.md"/);
});

test('a section without a note has no lesson, cards or quiz', async () => {
  const planDir = await plan(), outDir = await out();
  await buildCourses({ planDir, outDir });
  const s2 = await json(outDir, 'one/s/s2.json');
  assert.deepEqual([s2.lessonHtml, s2.cards, s2.quiz], ['', [], []]);
});

test('a note written from an older source is built and flagged out of date', async () => {
  const planDir = await plan({ notes: { s1: note('s1', 'OLD') } }), outDir = await out();
  await buildCourses({ planDir, outDir });
  const index = await json(outDir, 'one/index.json');
  assert.equal(index.sections[0].noteStale, true);
  assert.equal((await json(outDir, 'one/s/s1.json')).noteStale, true);
});

test('returns course cards and search entries for the app to merge', async () => {
  const planDir = await plan({ notes: { s1: note('s1', 'h1') } }), outDir = await out();
  const { cards, search } = await buildCourses({ planDir, outDir });
  assert.deepEqual(cards.map((c) => c.id), ['c-one-s1-1', 'c-one-s1-2', 'c-one-s1-3']);
  assert.deepEqual([cards[0].kind, cards[0].course, cards[0].section, cards[0].front, cards[0].back], ['question', 'one', 's1', 'What is A?', 'Thing A.']);
  const hit = search.find((e) => e.section === 's1');
  assert.deepEqual([hit.course, hit.courseTitle, hit.id, hit.title], ['one', 'Title one', '', 'First']);
  assert.match(hit.text, /Source text of the first section/);
});

test('upstream markup never reaches any output file', async () => {
  const planDir = await plan({ source: 'Hello <script>alert(1)</script> <img src=x onerror=alert(2)> [x](javascript:alert(3))' }), outDir = await out();
  await buildCourses({ planDir, outDir });
  for (const f of await readdir(join(outDir, 'content/courses'), { recursive: true })) {
    if (!f.endsWith('.json')) continue;
    const text = await readFile(join(outDir, 'content/courses', f), 'utf8');
    assert.doesNotMatch(text, /<script|<img|href=\\"javascript/i, f);
  }
});

import { validateCourses } from '../tools/validate.mjs';

test('validateCourses: a complete course passes in strict mode', async () => {
  const planDir = await plan({ notes: { s1: note('s1', 'h1'), s2: note('s2', 'h2') } }), outDir = await out();
  await buildCourses({ planDir, outDir });
  assert.deepEqual(await validateCourses(outDir + '/', { strict: true }), []);
});

test('validateCourses: strict mode reports a section without a note and a note that is out of date', async () => {
  const planDir = await plan({ notes: { s1: note('s1', 'OLD') } }), outDir = await out();
  await buildCourses({ planDir, outDir });
  const problems = (await validateCourses(outDir + '/', { strict: true })).join('\n');
  assert.match(problems, /one\/s2 has no study note/);
  assert.match(problems, /one\/s1: the study note is out of date/);
  assert.deepEqual(await validateCourses(outDir + '/', { strict: false }), []);
});

test('validateCourses: requires a current note for every section by default', async () => {
  const planDir = await plan({ notes: { s1: note('s1', 'OLD') } }), outDir = await out();
  await buildCourses({ planDir, outDir });
  const problems = (await validateCourses(outDir + '/')).join('\n');
  assert.match(problems, /one\/s2 has no study note/);
  assert.match(problems, /one\/s1: the study note is out of date/);
});

test('validateCourses: reports a note with too few quiz questions even outside strict mode', async () => {
  const short = note('s1', 'h1').replace(/\n3\. Q3\?[\s\S]*$/, '\n');
  const planDir = await plan({ notes: { s1: short } }), outDir = await out();
  await buildCourses({ planDir, outDir });
  assert.match((await validateCourses(outDir + '/', { strict: false })).join('\n'), /one\/s1: 2 quiz questions/);
});

test('validateCourses: [verify] marks never reach the output', async () => {
  const planDir = await plan({ source: 'A claim [verify] stays here' }), outDir = await out();
  await buildCourses({ planDir, outDir });
  assert.match((await validateCourses(outDir + '/', { strict: false })).join('\n'), /\[verify\]/);
});
