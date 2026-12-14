import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseStudy, studyProblems, isStale } from '../tools/courses/study.mjs';

const words = (n) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');
const note = ({ lesson = words(200), cards = ['What is X? :: A thing.', 'What is Y? :: Another.', 'What is Z? :: A third.'], quiz, section = 'the-llm', hash = 'h1' } = {}) => `---
section: ${section}
source_hash: ${hash}
---

## Lesson

${lesson}

## Cards

${cards.map((c) => `- ${c}`).join('\n')}

## Quiz

${quiz ?? [1, 2, 3].map((n) => `${n}. Question ${n}?\n   - a) First\n   - b) Second\n   - c) Third\n   Answer: ${'abc'[n - 1]}`).join('\n\n')}
`;
const section = { id: 'the-llm', hash: 'h1' };

test('a well-formed note parses into lesson, cards and quiz', () => {
  const s = parseStudy(note());
  assert.equal(s.section, 'the-llm');
  assert.equal(s.sourceHash, 'h1');
  assert.equal(s.words, 200);
  assert.deepEqual(s.cards[0], { front: 'What is X?', back: 'A thing.' });
  assert.equal(s.cards.length, 3);
  assert.equal(s.quiz.length, 3);
  assert.deepEqual(s.quiz[1], { q: 'Question 2?', options: ['First', 'Second', 'Third'], answer: 1 });
  assert.deepEqual(studyProblems(s, section), []);
});

test('a lesson outside 150 to 400 words is a problem', () => {
  assert.match(studyProblems(parseStudy(note({ lesson: words(149) })), section).join(), /lesson has 149 words/);
  assert.match(studyProblems(parseStudy(note({ lesson: words(401) })), section).join(), /lesson has 401 words/);
  assert.deepEqual(studyProblems(parseStudy(note({ lesson: words(150) })), section), []);
  assert.deepEqual(studyProblems(parseStudy(note({ lesson: words(400) })), section), []);
});

test('fewer than 3 or more than 6 cards is a problem', () => {
  assert.match(studyProblems(parseStudy(note({ cards: ['a :: b', 'c :: d'] })), section).join(), /2 cards/);
  assert.match(studyProblems(parseStudy(note({ cards: Array.from({ length: 7 }, (_, i) => `q${i} :: a${i}`) })), section).join(), /7 cards/);
});

test('a quiz must have exactly 3 questions', () => {
  const two = [1, 2].map((n) => `${n}. Q${n}?\n   - a) A\n   - b) B\n   - c) C\n   Answer: a`).join('\n\n');
  assert.match(studyProblems(parseStudy(note({ quiz: two })), section).join(), /2 quiz questions/);
});

test('a question needs at least 3 options and an answer letter among them', () => {
  const bad = [
    '1. Q1?\n   - a) A\n   - b) B\n   Answer: a',
    '2. Q2?\n   - a) A\n   - b) B\n   - c) C\n   Answer: d',
    '3. Q3?\n   - a) A\n   - b) B\n   - c) C\n   Answer: c',
  ].join('\n\n');
  const problems = studyProblems(parseStudy(note({ quiz: bad })), section).join('\n');
  assert.match(problems, /question 1 has 2 options/);
  assert.match(problems, /question 2: answer d is not one of the options/);
});

test('the section id in the note must match the section', () => {
  assert.match(studyProblems(parseStudy(note({ section: 'other' })), section).join(), /is for section other/);
});

test('isStale is true exactly when the source hash differs', () => {
  const s = parseStudy(note({ hash: 'h1' }));
  assert.equal(isStale(s, { hash: 'h1' }), false);
  assert.equal(isStale(s, { hash: 'h2' }), true);
});
