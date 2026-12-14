import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { sectionsFromOutline } from '../tools/courses/extract/outline-cards.mjs';
import { extractSections } from '../tools/courses/extract/index.mjs';

const fx = (n) => fileURLToPath(new URL(`./fixtures/courses/${n}`, import.meta.url));
const foundations = {
  id: 'f', extractor: 'outline-cards',
  options: { sections: [{ title: 'The LLM', from: 'What an LLM is' }, { title: 'Agents', from: 'The agent loop' }] },
  exclude: { sections: ['Introduction', 'Extras'], cards: ['Timeline one'] },
};

test('outline-cards: sections are the curated ones, in order, and excluded cards are missing', async () => {
  const sections = await extractSections(fx('foundations'), foundations);
  assert.deepEqual(sections.map((s) => [s.id, s.title, s.order]), [['the-llm', 'The LLM', 0], ['agents', 'Agents', 1]]);
  assert.doesNotMatch(sections[0].markdown, /Deep Blue|trainer|Welcome|extra that is excluded/i);
  assert.doesNotMatch(sections[1].markdown, /extra that is excluded/i);
});

test('outline-cards: visual, linked content, TODO, hidden slides and edit marks are gone', async () => {
  const [llm] = await extractSections(fx('foundations'), foundations);
  assert.match(llm.markdown, /### An LLM predicts the next token/);
  assert.match(llm.markdown, /returns a probability for every next token/);
  assert.match(llm.markdown, /The harness picks one/);
  assert.doesNotMatch(llm.markdown, /diagram with bars|must not appear|example\.com|\[verify\]|\[added\]|hidden/i);
});

test('outline-cards: files name the outline, and the hash follows the words', async () => {
  const [a] = await extractSections(fx('foundations'), foundations);
  assert.deepEqual(a.files, ['slides/outline.md']);
  const text = await readFile(fx('foundations') + '/slides/outline.md', 'utf8');
  const same = sectionsFromOutline(text, foundations)[0];
  const changed = sectionsFromOutline(text.replace('returns a probability', 'returns one probability'), foundations)[0];
  assert.equal(same.hash, a.hash);
  assert.notEqual(changed.hash, a.hash);
});

test('outline-cards: a missing section anchor is an error that names it', async () => {
  const broken = { ...foundations, options: { sections: [{ title: 'X', from: 'No such slide' }] } };
  await assert.rejects(() => extractSections(fx('foundations'), broken), /No such slide/);
});

const context = {
  id: 'c', extractor: 'chapter-decks',
  options: { chapters: [{ id: 'intro', title: 'Intro', part: 'slides/parts/01-intro.md', intro: 'Basics' }, { id: 'mcp', title: 'MCP', part: 'slides/parts/02-mcp.md', intro: 'The problem' }] },
};

test('chapter-decks: a chapter becomes sections split at divider slides, titled after the chapter', async () => {
  const sections = await extractSections(fx('context'), context);
  assert.deepEqual(sections.map((s) => [s.id, s.title]), [
    ['intro-basics', 'Intro · Basics'], ['intro-why-it-matters', 'Intro · Why it matters'],
    ['mcp-the-problem', 'MCP · The problem'], ['mcp-how-it-works', 'MCP · How it works'],
  ]);
});

test('chapter-decks: a slide gives its title, body text and its notes from a file or a comment', async () => {
  const [basics, why, problem] = await extractSections(fx('context'), context);
  assert.match(basics.markdown, /### The first slide[\s\S]*Plain slide text\.[\s\S]*The model reads all the tokens\./);
  assert.match(why.markdown, /### The second slide[\s\S]*A bullet from the slide body[\s\S]*Speaker notes written inline/);
  assert.match(problem.markdown, /### One protocol for many tools[\s\S]*Inline notes: agents times systems/);
});

test('chapter-decks: front matter, components, the chapter owner note and click markers are not imported', async () => {
  const text = (await extractSections(fx('context'), context)).map((s) => s.markdown).join('\n');
  assert.doesNotMatch(text, /frontmatter that must not appear|FancyDiagram|Owner: Someone|\[click\]|layout:/);
});

test('chapter-decks: files list the pages and notes the section was made from', async () => {
  const [basics] = await extractSections(fx('context'), context);
  assert.deepEqual(basics.files, ['slides/intro/pages/01-first.md', 'slides/intro/notes/01-first.md']);
});

test('chapter-decks: a src path that leaves the repository is refused', async () => {
  const evil = { id: 'e', extractor: 'chapter-decks', options: { chapters: [{ id: 'evil', title: 'Evil', part: 'slides/parts/03-evil.md' }] } };
  await assert.rejects(() => extractSections(fx('context'), evil), /outside the repository/);
});

test('chapter-decks: Vue markup in a slide body is dropped, plain text and code blocks stay', async () => {
  const text = (await extractSections(fx('context'), context)).map((s) => s.markdown).join('\n');
  assert.doesNotMatch(text, /Vue-only text|\$clicks|\{\{/);
  assert.match(text, /The slide body says MCP is a shared protocol\./);
  assert.match(text, /x = a < b/);
});

import { extractTasks } from '../tools/courses/extract/index.mjs';

test('tasks: the catalog lists the exercise files, and their text keeps TODO lines', async () => {
  const course = { id: 'f', options: { tasks: [{ id: 'lab-c01', title: 'C01: Setup check', file: 'lab/C01-setup/README.md' }] } };
  const [t] = await extractTasks(fx('foundations'), course);
  assert.deepEqual([t.id, t.title, t.file], ['lab-c01', 'C01: Setup check', 'lab/C01-setup/README.md']);
  assert.match(t.markdown, /fill in TODO 1 to 3/);
  assert.doesNotMatch(t.markdown, /author comment/);
  assert.ok(t.hash);
});

test('tasks: a listed file that is missing is an error that names it', async () => {
  const course = { id: 'f', options: { tasks: [{ id: 'x', title: 'X', file: 'lab/nope/README.md' }] } };
  await assert.rejects(() => extractTasks(fx('foundations'), course), /lab\/nope\/README\.md/);
});

test('tasks: a task file outside the repository is refused', async () => {
  const course = { id: 'f', options: { tasks: [{ id: 'x', title: 'X', file: '../../../../etc/hosts' }] } };
  await assert.rejects(() => extractTasks(fx('foundations'), course), /outside the repository/);
});
