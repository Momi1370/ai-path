import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validate } from '../tools/validate.mjs';
import { FORBIDDEN } from '../tools/build-content.mjs';

test('the generated content is complete and consistent', async () => {
  assert.deepEqual(await validate(), []);
});

test('nothing private is in the published files', async () => {
  for (const f of ['week.json', 'cards.json', 'videos.json', 'toc.json']) {
    const text = await readFile(new URL(`../content/${f}`, import.meta.url), 'utf8');
    for (const re of FORBIDDEN) assert.doesNotMatch(text, re, `${f} matches ${re}`);
  }
});

test('the service worker lists every module the app imports', async () => {
  const sw = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
  const { readdir } = await import('node:fs/promises');
  for (const dir of ['js', 'js/ui']) for (const f of await readdir(new URL(`../${dir}/`, import.meta.url))) if (f.endsWith('.js')) assert.ok(sw.includes(`'${dir}/${f}'`), `${dir}/${f} is missing from sw.js`);
});

test('every course has key ideas and every course has videos', async () => {
  const read = async (f) => JSON.parse(await readFile(new URL(`../content/courses/${f}.json`, import.meta.url), 'utf8'));
  const ready = (await read('catalog')).courses.filter((c) => c.state === 'ready').map((c) => c.id);
  const ideas = (await read('ideas')).groups.flatMap((g) => g.ideas), videos = (await read('videos')).courses;
  for (const id of ready) {
    assert.ok(ideas.some((x) => x.course === id), `${id} has no key idea`);
    assert.ok(videos.find((c) => c.id === id)?.videos.length, `${id} has no video`);
  }
});

test('every course file, the exam files included, is saved for offline use', async () => {
  const { readdir } = await import('node:fs/promises');
  const { files } = JSON.parse(await readFile(new URL('../content/precache.json', import.meta.url), 'utf8'));
  const built = (await readdir(new URL('../content/courses/', import.meta.url), { recursive: true })).filter((f) => f.endsWith('.json'));
  assert.ok(built.some((f) => f.endsWith('exam.json')));
  for (const f of built) assert.ok(files.includes(`content/courses/${f}`), `${f} is not precached`);
});
