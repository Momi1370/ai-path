import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extractSections, extractTasks } from '../tools/courses/extract/index.mjs';

async function repo(files) {
  const dir = await mkdtemp(join(tmpdir(), 'repo-'));
  for (const [path, text] of Object.entries(files)) {
    await mkdir(join(dir, path, '..'), { recursive: true });
    await writeFile(join(dir, path), text);
  }
  return dir;
}

const deck = {
  'slides/slides.md': ['---\nsrc: ./pages/01-cover.md\n---', '---\nsrc: ./pages/02-first.md\n---', '---\nsrc: ./pages/03-more.md\n---', '---\nsrc: ./pages/04-pause.md\n---', '---\nsrc: ./pages/05-second.md\n---', '---\nsrc: ./pages/06-end.md\n---'].join('\n\n'),
  'slides/pages/01-cover.md': '# Cover\n\nCover text.\n',
  'slides/pages/02-first.md': '# First\n\nFirst text.\n',
  'slides/pages/03-more.md': '# More\n\nMore text.\n',
  'slides/pages/04-pause.md': '# Pause\n\nCoffee.\n',
  'slides/pages/05-second.md': '# Second\n\nSecond text.\n',
  'slides/pages/06-end.md': '# Your turn\n\nAfter the end.\n',
};
const pages = (options) => ({ id: 'd', extractor: 'deck-pages', options });
const defs = [{ title: 'Start here', from: '02-first' }, { title: 'Then this', from: '05-second' }];

test('deck-pages: a section runs from its page to the next one, without skipped pages or what follows the end', async () => {
  const sections = await extractSections(await repo(deck), pages({ sections: defs, end: '06-end', skip: ['04-pause'] }));
  assert.deepEqual(sections.map((s) => [s.id, s.title, s.order]), [['start-here', 'Start here', 0], ['then-this', 'Then this', 1]]);
  assert.match(sections[0].markdown, /First text\.[\s\S]*More text\./);
  assert.doesNotMatch(sections[0].markdown, /Cover|Coffee|Second/);
  assert.doesNotMatch(sections[1].markdown, /After the end/);
  assert.deepEqual(sections[0].files, ['slides/pages/02-first.md', 'slides/pages/03-more.md']);
  assert.ok(sections[0].hash && sections[0].hash !== sections[1].hash);
});

test('deck-pages: a page that is gone is named, and sections out of deck order are refused', async () => {
  const dir = await repo(deck);
  await assert.rejects(() => extractSections(dir, pages({ sections: [{ title: 'X', from: '99-gone' }] })), /99-gone/);
  await assert.rejects(() => extractSections(dir, pages({ sections: [...defs].reverse() })), /not in deck order/);
  await assert.rejects(() => extractSections(dir, pages({ sections: defs, end: '02-first' })), /not in deck order/);
});

const linked = (files) => ({ id: 'l', extractor: 'linked', options: { sections: [{ title: 'What it is', files }] } });

test('linked: nothing is copied, only the file names and a hash that follows their content', async () => {
  const dir = await repo({ 'README.md': 'All rights reserved text.', 'docs/a.md': 'More.' });
  const [a] = await extractSections(dir, linked(['README.md', 'docs/a.md']));
  assert.deepEqual([a.id, a.title, a.order, a.markdown, a.files], ['what-it-is', 'What it is', 0, '', ['README.md', 'docs/a.md']]);
  await writeFile(join(dir, 'docs/a.md'), 'Changed.');
  const [b] = await extractSections(dir, linked(['README.md', 'docs/a.md']));
  assert.notEqual(b.hash, a.hash);
});

test('linked: a file outside the repository is refused and a missing file is an error', async () => {
  const dir = await repo({ 'README.md': 'x' });
  await assert.rejects(() => extractSections(dir, linked(['../../../../etc/hosts'])), /outside the repository/);
  await assert.rejects(() => extractSections(dir, linked(['nope.md'])), /nope\.md/);
});

test('tasks: without a licence no text is kept, but the hash still follows the source', async () => {
  const dir = await repo({ 'ex/README.md': 'Secret exercise text.' });
  const course = (license) => ({ id: 'c', license, options: { tasks: [{ id: 'ex-1', title: 'One', file: 'ex/README.md' }] } });
  const [closed] = await extractTasks(dir, course(null));
  const [open] = await extractTasks(dir, course('MIT'));
  assert.equal(closed.markdown, '');
  assert.equal(open.markdown, 'Secret exercise text.');
  assert.equal(closed.hash, open.hash);
  assert.equal(closed.file, 'ex/README.md');
});
