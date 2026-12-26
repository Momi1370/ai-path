import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseStudy } from '../tools/courses/study.mjs';
import { parseBank, bankProblems, parsePractical, practicalProblems, refersToOptions, combinesOptions } from '../tools/courses/exam.mjs';
import { parseGuide, guideProblems } from '../tools/courses/guide.mjs';

const lesson = '---\nsection: s1\nsource_hash: h\n---\n\n## Lesson\n\nOne two three.\n';
const rest = '\n## Cards\n\n- a :: b\n\n## Quiz\n\n1. Q?\n   - a) x\n   - b) y\n   - c) z\n   Answer: a\n';

test('study: the optional example is its own part and does not count as lesson words', () => {
  const s = parseStudy(`${lesson}\n## Example\n\nA run costs 2 tokens.\n${rest}`);
  assert.equal(s.example, 'A run costs 2 tokens.');
  assert.equal(s.words, 3);
  assert.equal(s.cards.length, 1);
  assert.equal(parseStudy(lesson + rest).example, '');
});

test('study: a "## " line inside a code block does not end the example', () => {
  const s = parseStudy(`${lesson}\n## Example\n\n\`\`\`python\n## setup\nx = 1\n\`\`\`\nAfter.\n${rest}`);
  assert.match(s.example, /## setup[\s\S]*After\./);
  assert.equal(s.quiz.length, 1);
});

const q = ({ n = 1, section = 's1', options = ['One', 'Two', 'Three', 'Four'], answer = 'c', why = 'Because three.' } = {}) =>
  `${n}. Question number ${n}?\n${section ? `   Section: ${section}\n` : ''}${options.map((o, i) => `   - ${'abcde'[i]}) ${o}`).join('\n')}\n${answer ? `   Answer: ${answer}\n` : ''}${why ? `   Why: ${why}\n` : ''}`;
const bankText = (n, section = (i) => (i % 2 ? 's1' : 's2')) => Array.from({ length: n }, (_, i) => q({ n: i + 1, section: section(i) })).join('\n');

test('bank: a question has text, section, options, answer and why', () => {
  const [a] = parseBank(`# Exam bank\n\nIntro line.\n\n${q()}`);
  assert.deepEqual(a, { q: 'Question number 1?', section: 's1', options: ['One', 'Two', 'Three', 'Four'], answer: 2, why: 'Because three.' });
});

test('bank: a why or question that wraps onto a second line is kept whole, headings are not', () => {
  const [a, b] = parseBank('1. Your agent loops.\n   What do you check first?\n   Section: s1\n   - a) A\n   - b) B\n   - c) C\n   - d) D\n   Answer: a\n   Why: First half.\n   Second half.\n\n## Part two\n\n2. Next?\n   Section: s1\n   - a) A\n');
  assert.equal(a.q, 'Your agent loops. What do you check first?');
  assert.equal(a.why, 'First half. Second half.');
  assert.equal(b.q, 'Next?');
});

test('bank: a code block in a question keeps its lines', () => {
  const [a] = parseBank('1. What does this print?\n\n   ```\n   print(1)\n\n   2. not a question\n   ```\n   Section: s1\n   - a) A\n   - b) B\n   - c) C\n   - d) D\n   Answer: b\n   Why: w\n');
  assert.equal(a.q, 'What does this print?\n\n```\nprint(1)\n\n2. not a question\n```');
  assert.equal(a.answer, 1);
});

test('bank: thirty good questions over the sections have no problems', () => {
  assert.deepEqual(bankProblems(parseBank(bankText(30)), ['s1', 's2']), []);
});

test('bank: too few questions and a section with fewer than 2 are reported', () => {
  const problems = bankProblems(parseBank(bankText(29, () => 's1')), ['s1', 's2']).join('\n');
  assert.match(problems, /has 29 questions \(needs at least 30\)/);
  assert.match(problems, /0 questions for section s2 \(needs at least 2\)/);
});

test('bank: each broken question is named with what is wrong', () => {
  const text = [q({ n: 1, options: ['A', 'B', 'C'], answer: 'a' }), q({ n: 2, answer: 'e' }), q({ n: 3, why: '' }), q({ n: 4, section: 'nope' }), q({ n: 5, section: '' }), q({ n: 6, answer: '' }), q({ n: 6 }).replace('6. ', '7. ')].join('\n');
  const problems = bankProblems(parseBank(text), ['s1']).join('\n');
  assert.match(problems, /question 1: 3 options \(needs 4\)/);
  assert.match(problems, /question 2: the answer is not one of the options/);
  assert.match(problems, /question 3: no Why/);
  assert.match(problems, /question 4: section nope is not in this course/);
  assert.match(problems, /question 5: section \(none\) is not in this course/);
  assert.match(problems, /question 6: the answer is not one of the options/);
  assert.match(problems, /question 7: same text as question 6/);
});

const practical = ({ pass = 70, cv = 'Built a thing: {result}.', rubric = '- [60] First thing\n- [40] Second thing' } = {}) =>
  `---\ntitle: Build it\nminutes: 90\npass: ${pass}\ncv_line: ${cv}\n---\n\n## Brief\n\nMake a thing.\n\n### Detail\n\nMore.\n\n## Hand in\n\n- A repo\n\n## Rubric\n\n${rubric}\n`;

test('practical: front matter, brief, hand in and rubric', () => {
  const p = parsePractical(practical());
  assert.deepEqual([p.title, p.minutes, p.pass, p.cvLine], ['Build it', 90, 70, 'Built a thing: {result}.']);
  assert.match(p.brief, /Make a thing\.[\s\S]*### Detail/);
  assert.equal(p.handIn, '- A repo');
  assert.deepEqual(p.rubric, [{ points: 60, text: 'First thing' }, { points: 40, text: 'Second thing' }]);
  assert.deepEqual(practicalProblems(p), []);
});

test('practical: a quoted value loses its quotes and a wrapped rubric line is kept whole', () => {
  const p = parsePractical(practical({ cv: '"Cut cost: {result}"', rubric: '- [100] A long\n  second line' }));
  assert.equal(p.cvLine, 'Cut cost: {result}');
  assert.deepEqual(p.rubric, [{ points: 100, text: 'A long second line' }]);
});

test('practical: wrong total, a line without points, a bad pass mark and a cv line without {result} are reported', () => {
  const p = parsePractical(practical({ pass: 0, cv: 'Built a thing', rubric: '- [60] One\n- no points here' }));
  const problems = [...practicalProblems(p), ...p.stray].join('\n');
  assert.match(problems, /rubric adds up to 60 \(needs 100\)/);
  assert.match(problems, /no points here/);
  assert.match(problems, /pass must be a number from 1 to 100/);
  assert.match(problems, /cv_line has no \{result\}/);
});

test('practical: an empty file names everything that is missing', () => {
  const problems = practicalProblems(parsePractical('')).join('\n');
  for (const w of ['title', 'minutes', 'pass', 'cv_line', 'Brief', 'Hand in', 'rubric']) assert.match(problems, new RegExp(w));
});

const guide = `---\ntask: lab-1\nminutes: 45\nneeds: laptop, uv\n---\n\n## Goal\n\nG\n\n## Before you start\n\nB\n\n## Steps\n\n1. S\n\n## Done when\n\nD\n\n## Keep as proof\n\nK\n`;

test('guide: front matter and the five parts', () => {
  const g = parseGuide(guide);
  assert.deepEqual([g.task, g.minutes, g.needs], ['lab-1', 45, 'laptop, uv']);
  assert.match(g.body, /^## Goal[\s\S]*## Keep as proof\n\nK$/);
  assert.deepEqual(guideProblems(g, 'lab-1'), []);
});

test('guide: a wrong task, a missing part and missing front matter are reported', () => {
  const problems = guideProblems(parseGuide(guide.replace('## Done when', '## Finished').replace('minutes: 45\n', '').replace('needs: laptop, uv\n', '')), 'lab-2').join('\n');
  assert.match(problems, /is for task lab-1, not lab-2/);
  assert.match(problems, /no minutes/);
  assert.match(problems, /no needs/);
  assert.match(problems, /no ## Done when/);
});

test('options are shuffled, so a Why may not point at them by letter or position', () => {
  for (const bad of ['The first two options only move data.', 'Option b is tempting.', 'The answer c) misses it.', 'Answer A ignores cost.', 'Unlike the last option, this one measures.', '(d) looks cheaper.', 'b is tempting but wrong.', 'Choice C skips the check.', 'Options a and d are both guesses.', 'The third choice hides it.', 'The former option is slower.']) assert.equal(refersToOptions(bad), true, bad);
  for (const fine of ['A run can answer a question.', 'The other options a user sees change nothing.', 'Call `f(a)` first, then `b)`.', 'Call <code>g(b)</code> first.', 'The first answer of the model was wrong.', 'The last step is a check.', 'Plan B is not needed: retry once.', 'You need a and the log.']) assert.equal(refersToOptions(fine), false, fine);
});

test('an option that stands for other options is found', () => {
  for (const bad of ['All of the above', 'None of the above.', 'Both a and b', 'Both (a) and (c)', 'Only a and c', 'b or d', 'None of the other options', 'The same as option b']) assert.equal(combinesOptions(bad), true, bad);
  for (const fine of ['Delete all of these files first', 'Both a cache and a queue', 'Either a retry or a timeout', 'Read the trace', 'None of the tools is called', 'None of them', 'All of these']) assert.equal(combinesOptions(fine), false, fine);
});

test('bank: a Why or an option that points at other options is a problem', () => {
  const problems = bankProblems(parseBank([q({ n: 1, why: 'Option b is tempting.' }), q({ n: 2, options: ['A', 'B', 'C', 'All of the above'] })].join('\n')), ['s1']).join('\n');
  assert.match(problems, /question 1: the Why points at an option by letter or position/);
  assert.match(problems, /question 2: an option points at other options/);
});
