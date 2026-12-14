import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, cp, readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchRepo, syncCourse } from '../tools/courses/sync.mjs';

const fixture = fileURLToPath(new URL('./fixtures/courses/foundations', import.meta.url));
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' }).trim();
const exists = (p) => access(p).then(() => true, () => false);

const course = {
  id: 'f', extractor: 'outline-cards',
  options: { sections: [{ title: 'The LLM', from: 'What an LLM is' }, { title: 'Agents', from: 'The agent loop' }], tasks: [{ id: 'lab-c01', title: 'C01', file: 'lab/C01-setup/README.md' }] },
  exclude: { sections: ['Introduction', 'Extras'], cards: ['Timeline one'] },
};

async function setup() {
  const dir = await mkdtemp(join(tmpdir(), 'sync-'));
  const repo = join(dir, 'origin'), plan = join(dir, 'plan');
  await cp(fixture, repo, { recursive: true });
  await mkdir(plan, { recursive: true });
  git(repo, 'init', '-q', '-b', 'main'); git(repo, 'add', '-A'); git(repo, 'commit', '-q', '-m', 'one');
  return { dir, repo, plan };
}
const info = { commit: 'abc', date: '2026-12-14T00:00:00+01:00' };

test('first sync adds every section and writes the snapshot, the tasks and the lock', async () => {
  const { repo, plan } = await setup();
  const report = await syncCourse(course, repo, info, plan);
  assert.deepEqual(report, { added: ['the-llm', 'agents'], changed: [], removed: [], staleNotes: [] });
  assert.match(await readFile(join(plan, 'courses/f/source/the-llm.md'), 'utf8'), /An LLM predicts the next token/);
  const index = JSON.parse(await readFile(join(plan, 'courses/f/source/index.json'), 'utf8'));
  assert.deepEqual(index.sections.map((s) => s.id), ['the-llm', 'agents']);
  assert.match(await readFile(join(plan, 'courses/f/tasks/lab-c01.md'), 'utf8'), /Setup check/);
  const lock = JSON.parse(await readFile(join(plan, 'courses/sources.lock.json'), 'utf8'));
  assert.equal(lock.f.commit, 'abc');
  assert.equal(lock.f.date, info.date);
  assert.deepEqual(Object.keys(lock.f.sections), ['the-llm', 'agents']);
  assert.deepEqual(Object.keys(lock.f.tasks), ['lab-c01']);
});

test('a second sync after one edit reports exactly that section as changed', async () => {
  const { repo, plan } = await setup();
  await syncCourse(course, repo, info, plan);
  const file = join(repo, 'slides/outline.md');
  await writeFile(file, (await readFile(file, 'utf8')).replace('until the model answers in text', 'until the model gives its answer in text'));
  const report = await syncCourse(course, repo, { ...info, commit: 'def' }, plan);
  assert.deepEqual(report, { added: [], changed: ['agents'], removed: [], staleNotes: [] });
});

test('a section removed upstream is reported, its file is deleted and its old note is stale', async () => {
  const { repo, plan } = await setup();
  await syncCourse(course, repo, info, plan);
  await mkdir(join(plan, 'courses/f/study'), { recursive: true });
  await writeFile(join(plan, 'courses/f/study/agents.md'), '---\nsection: agents\nsource_hash: old\n---\n## Lesson\nx\n');
  await writeFile(join(plan, 'courses/f/study/the-llm.md'), `---\nsection: the-llm\nsource_hash: ${JSON.parse(await readFile(join(plan, 'courses/sources.lock.json'), 'utf8')).f.sections['the-llm']}\n---\n## Lesson\nx\n`);
  const slim = { ...course, options: { ...course.options, sections: [course.options.sections[0]] }, exclude: { ...course.exclude, cards: [...course.exclude.cards, 'The agent loop'] } };
  const report = await syncCourse(slim, repo, info, plan);
  assert.deepEqual(report, { added: [], changed: [], removed: ['agents'], staleNotes: ['agents'] });
  assert.equal(await exists(join(plan, 'courses/f/source/agents.md')), false);
});

test('fetchRepo clones once, then fetches new commits', async () => {
  const { dir, repo } = await setup();
  const cache = join(dir, 'cache');
  const base = `file://${dir}/`;
  const first = await fetchRepo('origin', cache, { base });
  assert.match(first.commit, /^[0-9a-f]{40}$/);
  assert.match(first.date, /^\d{4}-\d\d-\d\d/);
  assert.equal(await exists(join(first.dir, 'slides/outline.md')), true);
  await writeFile(join(repo, 'NEW.md'), 'x'); git(repo, 'add', '-A'); git(repo, 'commit', '-q', '-m', 'two');
  const second = await fetchRepo('origin', cache, { base });
  assert.notEqual(second.commit, first.commit);
  assert.equal(await exists(join(second.dir, 'NEW.md')), true);
});
