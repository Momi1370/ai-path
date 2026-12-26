import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCourses } from '../tools/courses/build.mjs';
import { validateCourses } from '../tools/validate.mjs';
import { fixture, outDir, readCourse, bank, note, guide, practical } from './helpers/course-fixture.mjs';

async function built(options) {
  const out = await outDir();
  const result = await buildCourses({ planDir: await fixture(options), outDir: out });
  return { out, ...result };
}
const problems = async (options) => (await validateCourses((await built(options)).out + '/')).join('\n');

test('a section page carries its example, and a question in a card is shown as text, not markup', async () => {
  const { out, cards } = await built();
  const s1 = await readCourse(out, 'one/s/s1.json');
  assert.match(s1.exampleHtml, /takes <code>3<\/code> steps/);
  assert.match(cards[1].front, /<code>&lt;b&gt;<\/code>/);
});

test('exam.json holds the bank and the practical, rendered', async () => {
  const { out } = await built();
  const { bank: b, practical: p } = await readCourse(out, 'one/exam.json');
  assert.equal(b.length, 30);
  assert.deepEqual([b[0].id, b[0].section, b[0].answer, b[0].options.length, b[0].options[0]], ['one/bank#1', 's1', 2, 4, 'First 0']);
  assert.equal(b[0].q, 'BANKQUESTION 1 with <code>code</code>?');
  assert.equal(b[0].why, 'BANKWHY 1.');
  assert.deepEqual([p.title, p.minutes, p.pass, p.cvLine], ['Build a checker', 120, 70, 'Built a checker and measured it: {result}.']);
  assert.match(p.brief, /<p>Build the checker\.<\/p>/);
  assert.match(p.handIn, /<li>A public repository<\/li>/);
  assert.deepEqual(p.rubric.map((r) => [r.points, r.text]), [[60, 'The repository has a README'], [40, 'The result is measured']]);
  assert.ok(p.rubric[0].id && p.rubric[0].id !== p.rubric[1].id);
});

test('a task page carries our guide, and its file links point at the repository', async () => {
  const { out } = await built();
  const t = await readCourse(out, 'one/t/t1.json');
  assert.deepEqual([t.guide.minutes, t.guide.needs], [45, 'laptop, uv']);
  assert.match(t.guide.html, /<h2>Goal<\/h2>[\s\S]*OUR GUIDE/);
  assert.match(t.guide.html, new RegExp(`href="https://github.com/datamindedacademy/one/blob/${'a'.repeat(40)}/lab/one/main.py"`));
  assert.match(t.html, /UPSTREAM task/);
});

test('a course without the new files has no bank, practical, example or guide', async () => {
  const plain = (s) => note(s).replace(/## Example[\s\S]*?(?=## Cards)/, '');
  const { out } = await built({ files: { 'courses/one/exam/bank.md': null, 'courses/one/exam/practical.md': null, 'courses/one/guide/t1.md': null, 'courses/one/study/s1.md': plain('s1'), 'courses/one/study/s2.md': plain('s2') } });
  assert.deepEqual(await readCourse(out, 'one/exam.json'), { bank: null, practical: null });
  assert.equal((await readCourse(out, 'one/s/s1.json')).exampleHtml, '');
  assert.equal((await readCourse(out, 'one/t/t1.json')).guide, null);
  assert.deepEqual(await validateCourses(out + '/'), []);
});

test('a complete course passes, with a licence and without one', async () => {
  assert.equal(await problems(), '');
  assert.equal(await problems({ license: null }), '');
});

test('without a licence no source text is published, and source text left behind is a problem', async () => {
  const clean = await built({ license: null });
  assert.equal((await readCourse(clean.out, 'one/s/s1.json')).sourceHtml, '');
  assert.equal((await readCourse(clean.out, 'one/t/t1.json')).html, '');
  assert.equal((await readCourse(clean.out, 'catalog.json')).courses[0].license, null);
  const dirty = await built({ license: null, sourceText: 'ALL RIGHTS RESERVED' });
  for (const f of ['one/s/s1.json', 'one/t/t1.json']) assert.doesNotMatch(JSON.stringify(await readCourse(dirty.out, f)), /RESERVED/);
  const found = (await validateCourses(dirty.out + '/')).join('\n');
  assert.match(found, /one: source\/s1\.md: the course has no licence, so it may not carry source text/);
  assert.match(found, /one: tasks\/t1\.md: the course has no licence, so it may not carry source text/);
  assert.equal(dirty.search.some((e) => /RESERVED/.test(e.text)), false);
});

test('validate: the bank needs 30 questions, 2 a section, 4 options, a valid answer and a Why', async () => {
  const found = await problems({ files: { 'courses/one/exam/bank.md': bank(29).replace('   - d) Fourth 0\n', '').replace('Why: BANKWHY 2.', '').replace(/Answer: c(?=\n   Why: BANKWHY 3)/, 'Answer: z') } });
  assert.match(found, /one: exam bank has 29 questions/);
  assert.match(found, /one: bank question 1: 3 options/);
  assert.match(found, /one: bank question 2: no Why/);
  assert.match(found, /one: bank question 3: the answer is not one of the options/);
  assert.match(await problems({ files: { 'courses/one/exam/bank.md': bank().replace(/Section: s2/g, 'Section: s1') } }), /0 questions for section s2/);
});

test('validate: an empty bank file is not the same as no bank', async () => {
  assert.match(await problems({ files: { 'courses/one/exam/bank.md': 'To do.' } }), /exam bank has 0 questions/);
});

test('validate: the rubric adds up to 100 and has no stray line', async () => {
  const found = await problems({ files: { 'courses/one/exam/practical.md': practical.replace('- [40] The result is measured', '- [30] The result is measured\n- unscored line') } });
  assert.match(found, /one: practical: rubric adds up to 90/);
  assert.match(found, /one: rubric line without points: - unscored line/);
});

test('validate: every task needs a guide, a guide needs its parts, and a guide needs a task', async () => {
  assert.match(await problems({ files: { 'courses/one/guide/t1.md': null } }), /one\/t1: no lab guide/);
  const found = await problems({ files: { 'courses/one/guide/t1.md': guide('t1').replace('## Done when', '## Done'), 'courses/one/guide/gone.md': guide('gone') } });
  assert.match(found, /one: guide\/t1\.md: no ## Done when/);
  assert.match(found, /one: guide\/gone\.md: there is no task with this id/);
});

test('validate: [verify] in the new files is reported', async () => {
  assert.match(await problems({ files: { 'courses/one/guide/t1.md': guide('t1').replace('It runs.', 'It runs [verify].') } }), /one\/t1: contains \[verify\]/);
});

test('validate: a section quiz option may not stand for other options', async () => {
  const found = await problems({ files: { 'courses/one/study/s1.md': note('s1').replace('- c) Three', '- c) Both a and b') } });
  assert.match(found, /one\/s1: quiz question one\/s1#1 has an option that points at other options/);
});
